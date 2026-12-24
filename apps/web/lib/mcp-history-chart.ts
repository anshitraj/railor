import type { Insights, Route } from "./fx-insights";

/**
 * The price history chart shown inside a chat by apps that support MCP Apps (Claude, ChatGPT). The tool names
 * this resource, the app loads it in a sandboxed frame and then passes it the tool result. Other clients ignore
 * it and use the numbers in the text answer.
 * Spec: https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx
 */
export const HISTORY_CHART_URI = "ui://railor/price-history.html";
export const HISTORY_CHART_MIME = "text/html;profile=mcp-app";
/** Where the chart's points travel in a tool result. `_meta` reaches the chart and stays out of the model's context. */
export const HISTORY_CHART_META = "xyz.railor/price-history-chart";
/** More lines than this stop being tellable apart. The text answer lists every provider. */
const MAX_LINES = 4;

export interface HistoryChart {
  from: string;
  to: string;
  amount: number;
  dates: string[];
  reference: (number | null)[];
  /** Null on days with no recorded price: the line breaks there instead of guessing. */
  series: { name: string; values: (number | null)[] }[];
}

export function historyChart({ from, to, amount }: Route, report: Insights, stats: Insights["stats"]): HistoryChart {
  return {
    from, to, amount,
    dates: report.days.map((day) => day.date),
    reference: report.days.map((day) => day.reference),
    series: stats.slice(0, MAX_LINES).map((item) => {
      const payouts = new Map(item.observations.map((seen) => [seen.date, seen.payout]));
      return { name: item.latest.name, values: report.days.map((day) => payouts.get(day.date) ?? null) };
    }),
  };
}

// Self-contained: the frame has no network access, so there is nothing to fetch and no library to load.
const STYLE = `
:root{color-scheme:light;--surface:#fff;--ink:#191919;--muted:#666;--grid:#e6e6e6;--c0:#257de0;--c1:#f47230;--c2:#00b894;--c3:#f2a600}
:root[data-theme=dark]{color-scheme:dark;--surface:#191919;--ink:#efefef;--muted:#9c9c9c;--grid:#333;--c0:#338ced;--c1:#e76624;--c2:#00a888;--c3:#d28e05}
*{box-sizing:border-box}
body{margin:0;padding:16px;background:var(--surface);color:var(--ink);font:14px/1.45 var(--font-sans,system-ui,sans-serif)}
h1{margin:0;font-size:16px;font-weight:600}
p{margin:2px 0 12px;color:var(--muted);font-size:13px}
#plot{position:relative}
svg{display:block;width:100%;height:240px;overflow:visible;outline:none}
svg:focus-visible{outline:2px solid var(--c0);outline-offset:4px}
svg text{fill:var(--muted);font-size:12px;font-variant-numeric:tabular-nums}
#tip{position:absolute;top:0;pointer-events:none;background:var(--surface);border:1px solid var(--grid);border-radius:8px;padding:8px 10px;font-size:12px;white-space:nowrap;box-shadow:0 2px 10px rgba(0,0,0,.12)}
#tip b{display:block;margin-bottom:4px}
#tip div{display:flex;align-items:center;gap:6px}
#tip span:last-child{margin-left:auto;padding-left:14px;font-variant-numeric:tabular-nums}
table{width:100%;margin-top:12px;border-collapse:collapse;font-size:13px}
th,td{padding:6px 0;text-align:right;border-top:1px solid var(--grid);font-variant-numeric:tabular-nums}
thead th{border-top:0;color:var(--muted);font-weight:400}
th:first-child,td:first-child{text-align:left;font-weight:400}
.key{display:inline-block;flex:none;width:14px;height:0;margin-right:8px;vertical-align:middle;border-top:2px solid}
#tip .key{margin-right:0}
.ref{border-top-style:dashed;border-color:var(--muted)}
`;

const SCRIPT = `
(function(){
var KEY=${JSON.stringify(HISTORY_CHART_META)},NS="http://www.w3.org/2000/svg",data=null,at=-1,nextId=1;
var $=function(id){return document.getElementById(id)};
function send(message){message.jsonrpc="2.0";parent.postMessage(message,"*")}
function el(name,attrs,text){var node=document.createElementNS(NS,name);for(var k in attrs)node.setAttribute(k,attrs[k]);if(text!=null)node.textContent=text;return node}
function tag(name,className,text){var node=document.createElement(name);if(className)node.className=className;if(text!=null)node.textContent=text;return node}
function money(v,code){try{return new Intl.NumberFormat(undefined,{style:"currency",currency:code}).format(v)}catch(e){return v.toFixed(2)+" "+code}}
function day(d){return new Date(d+"T12:00:00Z").toLocaleDateString(undefined,{month:"short",day:"numeric",timeZone:"UTC"})}
function known(values){return values.filter(function(v){return typeof v==="number"&&isFinite(v)})}
function resize(){send({method:"ui/notifications/size-changed",params:{width:document.documentElement.clientWidth,height:Math.ceil(document.body.getBoundingClientRect().height)}})}
function theme(context){
  if(!context)return;
  if(context.theme)document.documentElement.dataset.theme=context.theme;
  var vars=context.styles&&context.styles.variables;
  if(vars&&vars["--font-sans"])document.documentElement.style.setProperty("--font-sans",vars["--font-sans"]);
}
function key(i){var k=tag("span","key"+(i<0?" ref":""));if(i>=0)k.style.borderColor="var(--c"+i+")";return k}
function lines(){var all=data.series.map(function(s,i){return{name:s.name,values:s.values,i:i}});if(known(data.reference).length)all.push({name:"Mid-market value",values:data.reference,i:-1});return all}
function message(text){$("sub").textContent=text;$("plot").hidden=true;$("rows").parentNode.hidden=true;resize()}
function draw(){
  if(!data)return;
  var all=lines(),seen=known([].concat.apply([],all.map(function(l){return l.values})));
  $("title").textContent="What "+money(data.amount,data.from)+" became in "+data.to;
  if(!data.series.length||!seen.length)return message("No recorded prices in this period.");
  $("sub").textContent="Recorded payout per day, "+day(data.dates[0])+" to "+day(data.dates[data.dates.length-1])+" (UTC). Gaps are days with no record.";
  $("plot").hidden=false;$("rows").parentNode.hidden=false;
  var svg=$("chart"),W=svg.clientWidth||600,H=240,low=Math.min.apply(null,seen),high=Math.max.apply(null,seen);
  var pad=(high-low||Math.abs(high)*.002||1)*.08;low-=pad;high+=pad;
  var axis=new Intl.NumberFormat(undefined,{maximumFractionDigits:high-low<5?2:0,minimumFractionDigits:high-low<5?2:0}),widest=Math.max(axis.format(low).length,axis.format(high).length);
  var R=widest*7+12,B=24,T=8,n=data.dates.length;
  var x=function(i){return n<2?(W-R)/2:4+i*(W-R-8)/(n-1)},y=function(v){return T+(high-v)/(high-low)*(H-T-B)};
  svg.setAttribute("viewBox","0 0 "+W+" "+H);svg.replaceChildren();
  for(var g=0;g<4;g++){var v=low+pad+(high-low-2*pad)*g/3;svg.append(el("line",{x1:0,x2:W-R,y1:y(v),y2:y(v),stroke:"var(--grid)"}),el("text",{x:W,y:y(v)+4,"text-anchor":"end"},axis.format(v)))}
  var ticks=Math.min(n-1,Math.max(1,Math.floor((W-R)/110)));
  for(var t=0;t<=ticks;t++){var i=ticks?Math.round(t*(n-1)/ticks):0;svg.append(el("text",{x:x(i),y:H-4,"text-anchor":n<2?"middle":t===0?"start":t===ticks?"end":"middle"},day(data.dates[i])))}
  all.slice().reverse().forEach(function(line){
    var path="",open=false,color=line.i<0?"var(--muted)":"var(--c"+line.i+")";
    line.values.forEach(function(v,i){
      if(typeof v!=="number"){open=false;return}
      path+=(open?"L":"M")+x(i).toFixed(1)+" "+y(v).toFixed(1);open=true;
      var alone=typeof line.values[i-1]!=="number"&&typeof line.values[i+1]!=="number";
      if(line.i>=0&&(alone||n<=7))svg.append(el("circle",{cx:x(i),cy:y(v),r:4,fill:color,stroke:"var(--surface)","stroke-width":2}));
    });
    svg.append(el("path",Object.assign({d:path,fill:"none",stroke:color,"stroke-width":line.i<0?1.5:2,"stroke-linejoin":"round","stroke-linecap":"round"},line.i<0?{"stroke-dasharray":"6 4"}:{})));
  });
  if(at>=0&&at<n){
    svg.append(el("line",{x1:x(at),x2:x(at),y1:T,y2:H-B,stroke:"var(--muted)"}));
    all.forEach(function(line){var v=line.values[at];if(typeof v==="number")svg.append(el("circle",{cx:x(at),cy:y(v),r:4,fill:line.i<0?"var(--muted)":"var(--c"+line.i+")",stroke:"var(--surface)","stroke-width":2}))});
  }
  tip(all,at>=0?x(at):0,W);
  var rows=$("rows");rows.replaceChildren();
  all.forEach(function(line){
    var values=known(line.values),row=tag("tr"),name=tag("td"),last=values[values.length-1];
    name.append(key(line.i),document.createTextNode(line.name));row.append(name);
    [last,Math.min.apply(null,values),Math.max.apply(null,values)].forEach(function(v){row.append(tag("td","",values.length?money(v,data.to):"No record"))});
    rows.append(row);
  });
  svg.setAttribute("aria-label",$("title").textContent+". "+$("sub").textContent+" The table below lists each provider.");
  resize();
}
function tip(all,x,W){
  var box=$("tip");box.hidden=at<0;if(at<0)return;
  box.replaceChildren(tag("b","",day(data.dates[at])));
  all.forEach(function(line){var v=line.values[at],row=tag("div");row.append(key(line.i),tag("span","",line.name),tag("span","",typeof v==="number"?money(v,data.to):"No record"));box.append(row)});
  var width=box.offsetWidth;box.style.left=Math.max(0,Math.min(W-width,x+12+width>W?x-width-12:x+12))+"px";
}
function point(event){
  if(!data)return;
  var box=$("chart").getBoundingClientRect(),n=data.dates.length,R=0,ticks=$("chart").querySelectorAll("line");
  if(ticks[0])R=box.width-Number(ticks[0].getAttribute("x2"));
  var next=n<2?0:Math.round((event.clientX-box.left-4)/(box.width-R-8)*(n-1));
  next=Math.max(0,Math.min(n-1,next));if(next!==at){at=next;draw()}
}
$("chart").addEventListener("pointermove",point);$("chart").addEventListener("pointerdown",point);
$("chart").addEventListener("pointerleave",function(){at=-1;draw()});
$("chart").addEventListener("blur",function(){at=-1;draw()});
$("chart").addEventListener("keydown",function(event){
  if(!data)return;var n=data.dates.length,from=at<0?n:at;
  var next={ArrowLeft:from-1,ArrowRight:at<0?0:at+1,Home:0,End:n-1}[event.key];
  if(next===undefined)return;event.preventDefault();at=Math.max(0,Math.min(n-1,next));draw();
});
function valid(chart){return chart&&Array.isArray(chart.dates)&&chart.dates.length&&Array.isArray(chart.series)&&Array.isArray(chart.reference)}
addEventListener("message",function(event){
  if(event.source!==parent)return;
  var m=event.data;if(!m||m.jsonrpc!=="2.0")return;
  if(m.id===1&&m.result){theme(m.result.hostContext);send({method:"ui/notifications/initialized",params:{}});resize();return}
  if(m.method==="ui/notifications/host-context-changed"){theme(m.params);draw();return}
  if(m.method==="ui/notifications/tool-result"){
    var result=m.params||{},chart=result._meta&&result._meta[KEY];
    if(result.isError||!valid(chart))return message("No chart for this answer. The numbers are in the reply.");
    data=chart;at=-1;draw();return;
  }
  if(m.method==="ui/notifications/tool-cancelled")return message("The price check was cancelled.");
  if(m.id!=null&&(m.method==="ping"||m.method==="ui/resource-teardown"))send({id:m.id,result:{}});
});
if(matchMedia("(prefers-color-scheme:dark)").matches)document.documentElement.dataset.theme="dark";
new ResizeObserver(function(){draw()}).observe($("plot"));
send({id:nextId,method:"ui/initialize",params:{protocolVersion:"2026-01-26",appInfo:{name:"railor-price-history",version:"1.0.0"},appCapabilities:{availableDisplayModes:["inline"]}}});
})();
`;

export const HISTORY_CHART_HTML = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Price history</title><style>${STYLE}</style></head>
<body>
<h1 id="title">Price history</h1>
<p id="sub" role="status">Loading recorded prices.</p>
<div id="plot" hidden><svg id="chart" role="img" tabindex="0"></svg><div id="tip" hidden></div></div>
<table hidden><thead><tr><th scope="col">Provider</th><th scope="col">Latest</th><th scope="col">Lowest</th><th scope="col">Highest</th></tr></thead><tbody id="rows"></tbody></table>
<script>${SCRIPT}</script>
</body>
</html>`;

export const historyChartResource = {
  uri: HISTORY_CHART_URI,
  name: "price_history_chart",
  title: "Price history chart",
  description: "Line chart of recorded daily payouts beside the mid-market value.",
  mimeType: HISTORY_CHART_MIME,
} as const;
