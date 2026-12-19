import { describe, expect, it } from "vitest";
import { alertCoverage, lastDueHour } from "./alert-coverage";
import { dueTickets, HOUR, ticketId } from "./collection-plan";

describe("hourly collection visibility",()=>{
  const slot=new Date("2026-02-05T23:00:00Z");
  const time=slot.getTime();
  const [a,b,c]=dueTickets(23).map(ticketId);
  const entry={slot,key:a!,observed:true,matched:true};
  it("waits until fifteen minutes past UTC midnight to count a missed check",()=>{
    expect(lastDueHour(time+HOUR+899999)).toBe(time);
    expect(lastDueHour(time+HOUR+900000)).toBe(time+HOUR);
    expect(alertCoverage([],time+HOUR)).toMatchObject({planned:696,saved:0,lastObserved:null});
  });
  it("counts distinct scheduled checks and distinguishes empty results from gaps",()=>{
    const result=alertCoverage([entry,entry,{...entry,key:b!,matched:false},
      {...entry,key:c!,observed:false},{...entry,key:"unknown"},{...entry,slot:new Date(time-24*HOUR)}],time+HOUR);
    expect(result.hours).toHaveLength(24);
    expect(result).toMatchObject({saved:3,observed:2,matched:1,lastObserved:slot.toISOString()});
    expect(result.hours.at(-1)).toMatchObject({planned:dueTickets(23).length,saved:3,observed:2,matched:1});
    expect(alertCoverage([entry],time+25*HOUR).lastObserved).toBeNull();
  });
});
