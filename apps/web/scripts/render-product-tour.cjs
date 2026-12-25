// From apps/web, with Playwright, Chrome and FFmpeg installed:
// node scripts/render-product-tour.cjs [metabolic|invoice]
// render-product-films.cjs draws the others.
const { chromium } = require("playwright");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { once } = require("node:events");

// The renderer runs offline in a browser. Each frame uses the same design grid and clock.
async function studio(assets) {
  const font = new FontFace("Brand", "url(" + assets.font + ")", { weight: "100 900" });
  document.fonts.add(await font.load());
  const images = {};
  for (const [key, src] of Object.entries(assets)) {
    if (key === "font") continue;
    const image = new Image();
    image.src = src;
    await image.decode();
    images[key] = image;
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 960;
  const c = canvas.getContext("2d", { alpha: false });
  c.scale(1.5, 1.5);
  c.lineJoin = c.lineCap = "round";
  const ink = "#201c26", muted = "#665f70", green = "#047457", white = "#fff", blue = "#036ab7";
  let t;
  const progress = (at, length = .55) => Math.max(0, Math.min(1, (t - at) / length));
  const ease = (at, length) => 1 - (1 - progress(at, length)) ** 3;
  function group(x, y, paint, alpha = 1, scale = 1, angle = 0) {
    if (alpha <= 0) return;
    c.save(); c.globalAlpha *= alpha; c.translate(x,y); c.scale(scale,scale); c.rotate(angle);
    paint(); c.restore();
  }
  function text(label,x,y,size = 21,weight = 540,color = ink,align = "left") {
    c.font = weight + " " + size + "px Brand";
    c.letterSpacing = (size >= 32 ? -1.3 : -.25) + "px";
    c.textAlign = align; c.fillStyle = color; c.fillText(label,x,y);
  }
  function box(x,y,w,h,r,color,shadow = false) {
    c.save();
    if (shadow) { c.shadowBlur = 43; c.shadowOffsetY = 18; c.shadowColor = "#10091738"; }
    c.beginPath(); c.roundRect(x,y,w,h,r); c.fillStyle=color; c.fill(); c.restore();
  }
  function line(path,color,width = 2) {
    c.strokeStyle = color; c.lineWidth = width; c.stroke(new Path2D(path));
  }
  function check(x,y,k = 1) {
    group(x,y,()=>{box(-14,-14,28,28,14,"#d3f8e6"); line("M-6 0L-2 4L6 -5",green,3);},k,k);
  }
  function logo(x,y,size = 38) {
    box(x+3,y+3,size,size,9,"#fb652d"); box(x,y,size,size,9,"#650125");
    c.drawImage(images.mark,x+size*.23,y+size*.15,size*.54,size*.7);
  }
  function gradient(y,h,a,b) {
    const g=c.createLinearGradient(0,y,0,y+h); g.addColorStop(0,a); g.addColorStop(1,b);return g;
  }
  function background(a,b) {
    box(0,0,640,640,0,gradient(0,640,a,b));
    for(let i=0;i<19;i++){
      const y=396+i*12, lift=48*Math.sin(t*.35+i*.034);
      line("M-5 "+y+" C200 "+(y-225+lift)+" 430 "+(y+165+lift)+" 650 "+(y-142+i*4), "#ffffff19",1);
    }
  }
  function pointer(x,y,at) {
    const k=ease(at,.7), tap=progress(at+.65,.3);
    group(x+(1-k)*85,y+(1-k)*78,()=>{
      const path=new Path2D("M0 0L6 27L12 19L20 31L26 27L18 16L29 15Z");
      c.fillStyle=ink;c.fill(path);c.strokeStyle=white;c.lineWidth=2;c.stroke(path);
    }, k*(1-ease(at+1,.35)),1-.24*Math.sin(tap*Math.PI));
  }
  function metabolic() {
    background("#08142e","#146aab");
    group(320,133-30*ease(1.28),()=>{
      box(-255,-51,510,82,25,white,true);
      const query="Who pays more on $1,000 to India?";
      text(query.slice(0,Math.ceil(progress(.1,1.25)*query.length))+(t<1.38?"|":""),-226,-1,23,560);
      box(187,-33,46,46,23,blue);line("M210 0V-20 M202 -12L210 -20L218 -12",white,3);
    });
    pointer(533,96,.69);
    const phase=ease(3.45,.7);
    group(320,288-92*phase,()=>{
      for(let i=0;i<3;i++) group(0,0,()=>{
        c.beginPath(); c.ellipse(0,0,146,53,0,0,Math.PI*2); c.strokeStyle="#a3eaff89"; c.lineWidth=1.3;c.stroke();
        const angle=t*2.4+i*2;
        box(146*Math.cos(angle)-5,53*Math.sin(angle)-5,10,10,5,white);
      },1-phase,1,i*1.05);
      box(-37,-37,74,74,22,white,true);
      line("M16 -11A21 21 0 1 1 10 -19 M-17 19L21 -21",blue,6);
    },1,1-.38*phase);
    ["Live prices","Terms","User reports"].forEach((name,i)=>{
      const k=ease(1.53+i*.23);
      group(145+i*175,442-25*k-153*phase,()=>{
        box(-81,-23,162,47,21,"#0c234bd9");
        text(name,-65,7,17,520,white); check(57,0,ease(2.4+i*.38));
      }, k);
    });
    const k=ease(3.86,.68);
    group(70,344-34*k,()=>{
      box(0,0,500,228,27,white,true);
      text("DashX pays ₹138.36 more",24,49,30,670);
      text("After fees on this transfer",24,80,20,480,muted);
      ["DashX","Infinity"].forEach((name,i)=>{
        const y=100+i*57;
        box(15,y,470,52,13,i?"#f5f6fa":"#e2f8ed");
        c.drawImage(images[name],26,y+9,34,34);
        text(name,70,y+34,21,620); text(i?"₹91,781.39":"₹91,919.75",464,y+35,23,660,i?ink:green,"right");
      });
    },k);
  }
  function invoice() {
    background("#142b2c","#277562");
    const k=ease(.05,.85), shift=ease(3.25,.95);
    group(320-39*shift,390-90*k-58*shift,()=>{
      box(-193,-213,386,426,14,white,true);
      logo(-165,-184,32);text("INVOICE",163,-157,27,690,ink,"right");
      text("INV-1048",-164,-95,24,640);text("North Studio",165,-95,20,520,muted,"right");
      line("M-163 -74H163","#dadede",1);
      text("Design work",-164,-24,20);text("$1,000.00",164,-24,21,610,ink,"right");
      text("Total due",-164,42,22,590);text("1,000 USD",164,42,24,650,ink,"right");
      text("Receive in",-164,109,20);text("INR",164,109,21,610,ink,"right");
      for(let i=0;i<3;i++)box(-164,146+i*13,200-i*32,5,2,"#dedfe5");
      const scan=progress(1.1,1.82);
      if(scan>0 && scan<1){
        const y=-190+404*scan;
        box(-193,y-65,386,65,0,gradient(y-65,65,"#10cc9c00","#10cc9c55"));
        line("M-198 "+y+"H198","#10cc9c",3);
      }
      for(let i=0;i<3;i++)check(192,-102+70*i,ease(1.54+i*.38));
    },1,1-shift*.22,.07*(1-k)-shift*.1);
    group(320,495-101*shift,()=>{
      box(-239,-116,478,242,24,white,true);
      text("Compare invoice routes",-211,-66,27,660);
      text("1,000 USD → INR",-210,-28,21,510,muted);
      ["DashX","Infinity"].forEach((name,i)=>{
        group(-218,-6+i*58,()=>{
          box(0,0,436,52,13,i?"#f6f5f4":"#ddf7ee");
          c.drawImage(images[name],12,9,34,34);
          text(name,57,34,21,610);
          text(i?"2 days":"24 hours",167,33,18,510,muted);
          text(i?"₹91,781.39":"₹91,919.75",422,34,22,650,i?ink:green,"right");
        },ease(4+i*.3));
      });
    },shift,.88+.12*shift);
    pointer(446,407,5.1);
    group(320,550,()=>{box(-121,-24,242,48,22,"#1c332c");check(-92,0);text("Route selected",-63,8,22,560,white);},ease(5.85));
  }
  window.renderFrame = ([scene,frame]) => {
    t=frame/30;
    ({metabolic,invoice})[scene]();
    return canvas.toDataURL("image/jpeg",frame === 206 ? .8 : .97).split(",")[1];
  };
}
async function main(){
  const browser = await chromium.launch({channel:"chrome"});
  try{
    const page = await browser.newPage();
    const asset = (file,type) => "data:"+type+";base64,"+fs.readFileSync("public/"+file).toString("base64");
    await page.evaluate(studio, {
      font: asset("fonts/bricolage-grotesque-latin-wght.woff2","font/woff2"),
      mark: asset("brand/railor-r.png","image/png"),
      DashX: asset("brand/providers/dashx.webp","image/webp"),
      Infinity: asset("brand/providers/infinity.webp","image/webp"),
    });
    const folder="public/video/products";
    fs.mkdirSync(folder,{recursive:true});
    for(const scene of process.argv.length>2 ? process.argv.slice(2) : ["metabolic","invoice"]){
      if (!["metabolic", "invoice"].includes(scene)) throw new Error("Unknown public product");
      const base=folder+"/"+scene;
      const ff=spawn("ffmpeg",["-v","error","-y","-f","image2pipe","-framerate","30","-c:v","mjpeg","-i","-","-an","-c:v","libx264","-threads","4","-preset","fast","-crf","22","-pix_fmt","yuv420p","-movflags","+faststart",base+".mp4"],{stdio:["pipe","ignore","inherit"]});
      const closed=once(ff,"close");
      for(let frame=0;frame<240;frame++){
        const jpg=Buffer.from(await page.evaluate(a=>window.renderFrame(a),[scene,frame]),"base64");
        if(frame===206) fs.writeFileSync(base+".jpg",jpg);
        if(!ff.stdin.write(jpg))await once(ff.stdin,"drain");
      }
      ff.stdin.end();
      if((await closed)[0])throw new Error(scene);
      console.log(base,fs.statSync(base+".mp4").size);
    }
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
