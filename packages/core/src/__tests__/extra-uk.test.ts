import { describe,expect,it,vi } from "vitest";
import { readIftin, readTalk, ukQuotes } from "../public-pricing/extra-uk.js";
describe("UK calculator scope and amounts",()=>{
 const result="Amount to send GBP £90 Transfer Charge GBP £10 Exchange Rate GBP £1 = $2 Total amount to send GBP £100 Local currency payout GBP $ 180 TOTAL TO SEND (GBP): £100 PAYOUT (USD): $ 180";
 const talk="Sending amount: 100 GBP Fee: 4 GBP Fee: 0 GBP Total to pay: 100 GBP They receive: 2,000 ERN TRANSFER NOW AND SAVE Rate: 1 GBP 20 ERN";
 it("requires the entered payout and all four source totals to agree",()=>{
  expect(readIftin(result,180)).toMatchObject({total:100,fee:10,rate:2,payout:180});
  expect(readIftin(result,100)).toBeNull();
  expect(readIftin(result.replace("£90","£95"),180)).toBeNull();
  expect(readIftin(result.replace("£100","£105"),180)).toBeNull();
 });
 it("preserves struck fees and rejects mismatched or stale totals",()=>{
  expect(readTalk(talk,100,true)).toMatchObject({fee:0,original:4,payout:2000});
  expect(readTalk(talk,100,false)).toBeNull();
  expect(readTalk(talk,98,true)).toBeNull();
  expect(readTalk(talk.replace("2,000","1,999"),100,true)).toBeNull();
 });
 it("never uses a Somali USD payout as a price to the US",async()=>{
  const open=vi.fn();
  expect(await ukQuotes({sourceCurrency:"GBP",destinationCurrency:"USD",destinationCountry:"US",amount:200,
    context:{profile:"personal",country:"GB",direction:"send",purpose:"personal"}},new Date(),open)).toEqual([]);
  expect(open).not.toHaveBeenCalled();
 });
});
