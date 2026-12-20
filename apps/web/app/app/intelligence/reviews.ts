"use server";

import { headers } from "next/headers";
import { and, desc, eq, inArray, isNull, isNotNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, pricingReviews as reviews, pricingWindows, users, organizationMembers } from "@railor/database";
import { getSession } from "../../../lib/auth";
import { consumeLimit, requestIdentityFromHeaders } from "../../../lib/rate-limit";
import { canEditFxMonitor } from "../../../lib/workspace-profile";
import { groupKey, matchedGroups, type Capture } from "../../../lib/intraday";
import { proposalGate, recordDecision, type Inputs } from "../../../lib/price-decision";

const field=z.string().max(24);
const note=z.string().trim().min(1).max(300);
const mutation=z.discriminatedUnion("kind",[
  z.object({kind:z.literal("submit"),id:z.string().uuid(),capture:z.string().uuid(),group:z.string().max(120),
    slug:z.string().max(120),action:z.enum(["Hold price","Investigate","Propose match"]),reason:note,
    inputs:z.object({payout:field,funding:field,contribution:field,floor:field,volume:field}).strict()}).strict(),
  z.object({kind:z.literal("review"),id:z.string().uuid(),outcome:z.enum(["Approved","Declined"]),comment:note}).strict(),
]);
type Summary={
  evidence?:{
    id:string; capturedAt:string; observedAt:string; expiresAt:string|null; reviewBefore?:string|null;
    product:string; fee:number|null; feeCurrency:string|null; rate:number|null;
    reference:Pick<NonNullable<Capture["reference"]>,"source"|"rate"|"observedAt">|null;
  };
  context:string;check:string;result:string;from:string;to:string;target:number;name:string;url:string};
export type ReviewItem={
  provider:string;authorName:string|null;reviewerName:string|null;
  id:string; submitted:string; author:string; mine:boolean; action:string; rationale:string;
  summary:Summary; inputs:Inputs; outcome:string|null; reviewer:string|null; reviewed:string|null; comment:string|null;
};
type Queue={items:ReviewItem[];more:boolean;canReview:boolean};
async function access(scope:string) {
  const session=await getSession();
  const org=session?.organization;
  if(!org || !session || !canEditFxMonitor(org,session.role) || scope!==org.id+"."+session.user.id)return;
  if(!await consumeLimit("pricing-reviews",requestIdentityFromHeaders(await headers()),60,60_000))return;
  return {org:org.id,user:session.user.id,canReview:session.role==="admin" || session.role==="owner"};
}

export async function loadReviews(scope:string,closed:boolean,page:number):Promise<Queue|null> {
  try {
    const user=await access(scope);
    if(!user || typeof closed!=="boolean" || !Number.isSafeInteger(page) || page<0 || page>10000)return null;
    const db=await getDb();
    const rows=await db.select().from(reviews).where(and(eq(reviews.organizationId,user.org),
      closed?isNotNull(reviews.outcome):isNull(reviews.outcome)))
      .orderBy(desc(closed?reviews.reviewedAt:reviews.submittedAt),desc(reviews.id)).limit(21).offset(page*20);
    const ids=[...new Set(rows.flatMap(r=>r.reviewerId?[r.authorId,r.reviewerId]:[r.authorId]))];
    const people=ids.length?await db.select({id:users.id,name:users.name}).from(users)
      .innerJoin(organizationMembers,eq(organizationMembers.userId,users.id))
      .where(and(eq(organizationMembers.organizationId,user.org),inArray(users.id,ids))):[];
    const names=new Map(people.map(p=>[p.id,p.name?.trim()||null]));
    return {canReview:user.canReview,more:rows.length>20,items:rows.slice(0,20).map(r=>({
      provider:r.provider,authorName:names.get(r.authorId)??null,reviewerName:names.get(r.reviewerId??"")??null,
      id:r.id,submitted:r.submittedAt.toISOString(),author:r.authorId,mine:user.user===r.authorId,action:r.action,
      rationale:r.rationale,summary:r.summary as Summary,inputs:r.assumptions as Inputs,outcome:r.outcome,
      reviewer:r.reviewerId,reviewed:r.reviewedAt?.toISOString()??null,comment:r.comment,
    }))};
  } catch {return null;}
}

export async function updateReview(scope:string,request:z.infer<typeof mutation>):Promise<{ok:boolean;message:string;duplicate?:boolean}> {
  const fail=(message:string)=>({ok:false,message});
  try {
    const user=await access(scope);
    if(!user)return fail("Check your workspace access and try again.");
    const parsed=mutation.safeParse(request);
    if(!parsed.success)return fail("Check the proposal and include a note.");
    const data=parsed.data;
    const db=await getDb();
    if(data.kind==="review") {
      if(!user.canReview)return fail("An owner or admin must review this proposal.");
      // The server sets the deadline on submission from the immutable capture,
      // including both providers' expiry and the next scheduled check. Reject
      // approvals of legacy match proposals without this proof. Declines and
      // investigations stay available.
      const stillValid=data.outcome==="Approved"?sql`(${reviews.action} <> 'Propose match'
        or (${reviews.summary} #>> '{evidence,reviewBefore}')::timestamptz > ${new Date(Date.now()).toISOString()}::timestamptz)`:undefined;
      const updated=await db.update(reviews).set({reviewerId:user.user,comment:data.comment,
        outcome:data.outcome,reviewedAt:sql`now()`}).where(and(eq(reviews.id,data.id),
        eq(reviews.organizationId,user.org),isNull(reviews.outcome),ne(reviews.authorId,user.user),stillValid)).returning({id:reviews.id});
      return updated.length?{ok:true,message:"Review recorded."}:fail("This proposal is unavailable, expired or requires another reviewer.");
    }
    const [row]=await db.select().from(pricingWindows).where(eq(pricingWindows.id,data.capture));
    if(!row)return fail("This check is unavailable.");
    const payload=row.payload as Capture;
    const target=matchedGroups(payload.rows).find(g=>groupKey(g[0]!)===data.group)?.find(q=>q.slug===data.slug);
    if(!target)return fail("Choose a provider with a comparable quote.");
    const record={id:row.id,payload,slot:row.slot.toISOString(),signals:[]};
    const now=Date.now();
    const gate=data.action==="Propose match"?proposalGate(record,target,now):null;
    if(gate?.issue)return fail(gate.issue+". Choose another quote or investigate.");
    const decision=recordDecision(record,target,data.inputs,data.action,data.reason,now);
    if(!decision)return fail("Check your margin floor, offer and pricing inputs.");
    const {context,check,result}=decision;
    const inserted=await db.insert(reviews).values({
      id:data.id,organizationId:user.org,authorId:user.user,captureId:row.id,provider:target.slug,
      action:data.action,rationale:data.reason,assumptions:data.inputs,
      summary:{context,check,result,evidence:{
        id:row.id,capturedAt:payload.capturedAt,observedAt:target.observedAt,expiresAt:target.expiresAt,reviewBefore:gate?.reviewBefore,
        product:target.product,fee:target.fee,feeCurrency:target.feeCurrency,rate:target.rate,
        reference:payload.reference?{source:payload.reference.source,observedAt:payload.reference.observedAt,rate:payload.reference.rate}:null,
      },from:payload.ticket.from,to:payload.ticket.to,target:target.payout,name:target.name,url:target.url},
    }).onConflictDoNothing().returning({id:reviews.id});
    return inserted.length?{ok:true,message:"Submitted to Reviews."}:{...fail("Check Reviews for a previous submission."),duplicate:true};
  } catch {return fail("Couldn’t confirm the update. Check Reviews before retrying.");}
}
