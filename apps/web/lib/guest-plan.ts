import type { Ticket } from "./collection-plan";

// A quote for one budget must never be scaled to another amount.
const budgets: [string,string,number,string,string?,string?][] = [
  ["JPY","PHP",30000,"brastel-remit"], ["JPY","INR",30000,"brastel-remit"],
  ["JPY","IDR",30000,"brastel-remit"], ["JPY","AUD",30000,"jrf"],
  ["AUD","INR",1000,"gmt-money"], ["AUD","IDR",1000,"kangaroo-service"],
  ["GBP","GHS",500,"unity-link"], ["NZD","TOP",500,"imex-money-transfer"],
  ["EUR","GNF",300,"cashminute","FR","GN"],
  ["GBP","USD",200,"iftin-express","GB","SO"],
  ["GBP","ERN",200,"talkremit","GB","ER"],
  ["CAD","CUP",100,"duales","CA","CU"],
  ["EUR","GHS",300,"unity-monetary-services-bv","NL","GH"],
  ["CLP","PEN",101997,"afex","CL","PE"],
  ["NZD","FJD",500,"lotus-foreign-exchange-ltd","NZ","FJ"],
  ["NZD","AUD",500,"lotus-foreign-exchange-ltd","NZ","AU"],
  ["GBP","GMD",200,"yayeh-instant-services","GB","GM"],
  ["AUD","PKR",500,"sydney-forex-pty-ltd","AU","PK"],
  ["GBP","KES",100,"dahabshiil","GB","KE"],
  ["AUD","BDT",500,"fast-remit","AU","BD"],
  ["AUD","PHP",500,"orbitremit","AU","PH"],
  ["AUD","PHP",200,"rocket-remit","AU","PH"],
  ["USD","BDT",500,"sonali-exchange-company","US","BD"],
  ["USD","MXN",300,"pangea","US","MX"],
];
export const guestTickets = budgets.map(([from,to,amount]):Ticket=>({from,to,amount,profile:"personal"}));
export const guestScope = (ticket:Ticket)=>ticket.profile==="personal" ?
  budgets.find(([from,to,amount])=>from===ticket.from && to===ticket.to && amount===ticket.amount) : undefined;
export const guestTicket = (ticket:Ticket)=>guestScope(ticket)?.[3];
export const browserProviders = new Set(budgets.map(b=>b[3]).filter(id=>!["gmt-money","brastel-remit","sydney-forex-pty-ltd","sonali-exchange-company"].includes(id)));
