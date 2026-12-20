import { describe, expect, it } from "vitest";
import { alertCoverage, lastDueHour } from "./alert-coverage";
import { dueTickets, HOUR, ticketId } from "./collection-plan";

describe("hourly collection visibility",()=>{
  const slot=new Date("2026-02-05T23:00:00Z");
  const time=slot.getTime();
  const [a,b,c]=dueTickets(23).map(ticketId);
  const entry={slot,key:a!,observed:true,matched:true};
  it("omits pre-launch hours while retaining all post-launch gaps",()=>{
    expect(alertCoverage([],time+HOUR,Infinity).hours).toHaveLength(0);
    const result=alertCoverage([entry],time+HOUR,time-3*HOUR);
    expect(result.hours).toHaveLength(4);
    expect(result.saved).toBe(1);
    expect(result.planned).toBe([20,21,22,23].reduce((n,h)=>n+dueTickets(h).length,0));
  });
  it("waits until fifteen minutes past UTC midnight to count a missed check",()=>{
    expect(lastDueHour(time+HOUR+899999)).toBe(time);
    expect(lastDueHour(time+HOUR+900000)).toBe(time+HOUR);
    expect(alertCoverage([],time+HOUR)).toMatchObject({planned:840,saved:0,lastObserved:null});
  });
  it("counts distinct scheduled checks and distinguishes empty results from gaps",()=>{
    const result=alertCoverage([entry,entry,{...entry,key:b!,matched:false},
      {...entry,key:c!,observed:false},{...entry,key:"unknown"},{...entry,slot:new Date(time-24*HOUR)}],time+HOUR);
    expect(result.hours).toHaveLength(24);
    expect(result).toMatchObject({saved:3,observed:2,matched:1,lastObserved:slot.toISOString()});
    expect(result.hours.at(-1)).toMatchObject({planned:dueTickets(23).length,saved:3,observed:2,matched:1});
    expect(alertCoverage([entry],time+25*HOUR).lastObserved).toBeNull();
  });
  it("does not count today's new hourly priorities against yesterday's six-hour schedule",()=>{
    const old={...entry,scheduled:false};
    expect(alertCoverage([old],time+HOUR)).toMatchObject({planned:696,saved:1});
    const upgraded={...entry,scheduled:true};
    const before={...old,slot:new Date(time-HOUR)};
    expect(alertCoverage([before,upgraded],time+HOUR)).toMatchObject({planned:702,saved:2});
  });
});
