// Start the real production HTTP server on loopback. All database and email I/O
// is replaced inside this test process. No live credentials or recipients.
const {PGlite}=require("@electric-sql/pglite");
const {randomUUID}=require("node:crypto");
const assert=require("node:assert/strict");
const http=require("node:http");
const db=new PGlite();
const mail=[];
const originalFetch=global.fetch;
global.fetch=async(url,options)=>{
 const target=new URL(url.url??url);
 if(target.hostname==="api.invalid"||target.hostname==="api.offline.invalid"){
   const {query,params}=JSON.parse(options?.body??await url.text());
   const result=await db.query(query,params,{rowMode:"array"});
   const rows=result.rows.map(row=>row.map(v=>v==null?null:v instanceof Date?v.toISOString():typeof v==="boolean"?(v?"t":"f"):typeof v==="object"?JSON.stringify(v):String(v)));
   return Response.json({...result,rows,rowCount:rows.length});
 }
 if(target.hostname==="api.resend.com"){
   mail.push(JSON.parse(options?.body??await url.text()));
   return Response.json({id:randomUUID()});
 }
 if(target.hostname!=="127.0.0.1")throw Error("Unexpected external request in test "+target.hostname);
 return originalFetch(url,options);
};
const password=randomUUID();
const email="admin@example.org";
const setupKey=randomUUID();
Object.assign(process.env,{NODE_ENV:"production",AUTH_SECRET:randomUUID(),INITIAL_SETUP_KEY:setupKey,DATABASE_URL:"postgres://test:test@offline.invalid/test",CONTACT_EMAIL:"inbox@example.org",RESEND_API_KEY:"test",RESEND_FROM_EMAIL:"team@example.org",NEXT_PUBLIC_SITE_URL:"https://example.org",NEXT_TELEMETRY_DISABLED:"1"});
async function main(){
 await db.exec("CREATE TABLE app_metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL); INSERT INTO app_metadata VALUES ('local-json-import-v1','complete')");
 const server=http.createServer();
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const port=server.address().port;
 const app=require("next")({dev:false,hostname:"127.0.0.1",port});
 await app.prepare();
 server.on("request",app.getRequestHandler());
 const request=async(path,method="GET",data,cookie="",status=200)=>{
   const res=await fetch("http://127.0.0.1:"+port+"/api/"+path,{method,redirect:"manual",headers:{cookie,"Content-Type":"application/json"},body:JSON.stringify(data)});
   assert.equal(res.status,status,method+" "+path+" returned "+res.status);
   return res;
 };
 const cookie=r=>r.headers.get("set-cookie").split(";")[0];
 const origin="http://127.0.0.1:"+port;
 const signIn=await (await fetch(origin+"/signin")).text();
 assert.ok(signIn.includes("ChapTech") && signIn.includes("current-password"));
 for(const asset of ["/brand/ChapTech-Horizontal.svg","/brand/ChapTech-Horizontal-DarkBG.svg","/icon.svg"]){
   const image=await fetch(origin+asset,{redirect:"manual"});
   assert.equal(image.status,200,asset);
   assert.match(image.headers.get("content-type"),/image\/svg/);
 }
 await request("auth/setup");
 const health=await request("health");
 assert.match(health.headers.get("cache-control"),/no-store/);
 assert.equal(health.headers.get("x-content-type-options"),"nosniff");
 assert.equal(health.headers.get("x-frame-options"),"DENY");
 assert.match(health.headers.get("content-security-policy"),/frame-ancestors 'none'/);
 await request("agency","GET",undefined,"",401);
 const foreign=await fetch("http://127.0.0.1:"+port+"/api/inquiries",{method:"POST",headers:{origin:"https://foreign.invalid"}});
 assert.equal(foreign.status,403);
 const admin=cookie(await request("auth/setup","POST",{email,password,name:"Admin",setupKey},"",201));
 await request("auth/setup","POST",{email,password,name:"Admin",setupKey},"",409);
 const staff={email:"staff@example.org",password,name:"Consultant"};
 const member=await (await request("admin/team","POST",staff,admin,201)).json();
 const login=async()=>{
   const response=await request("auth/login","POST",staff);
   const attributes=response.headers.get("set-cookie");
   for(const flag of [/; HttpOnly/i,/; Secure/i,/; SameSite=Lax/i])assert.match(attributes,flag);
   return cookie(response);
 };
 const consultant=await login();
 assert.ok(consultant.startsWith("chaptech_session="));
 await request("admin/team","GET",undefined,consultant,403);
 await request("destinations","POST",{},consultant,403);
 await request("inquiries","POST",{email:"guest@example.org",name:"Guest",message:"Plan a city break",destination:"Kruger"});
 assert.equal((await (await request("agency","GET",undefined,consultant)).json()).records.length,1);
 const [d]=await (await request("destinations","GET",undefined,consultant)).json();
 const input={clientName:"Guest",clientEmail:"guest@example.org",startDate:"2030-02-02",endDate:"2030-02-04",passengers:2,currency:"ZAR",pricingItems:[{name:"Package",amount:300}],supplierCost:125,customAgenda:[{day:1,title:"Explore",description:"Tour",destinationName:d.name}],destinations:[d],consultantNotes:"Welcome"};
 const p=await (await request("proposals","POST",input,consultant,201)).json();
 const path="proposals/"+p.id;
 const manage=path+"/manage";
 await request(path,"GET",undefined,"",404);
 await request(path+"/pdf","GET",undefined,"",404);
 await request(path,"PATCH",{status:"Approved",revision:0},"",409);
 await request(path+"/send","POST",{revision:0},consultant);
 assert.ok(mail.some(m=>m.subject.includes("proposal from ChapTech")));
 assert.ok(mail.some(m=>m.text.includes("/itinerary/"+p.id)));
 const client=await (await request(path)).json();
 assert.equal(client.supplierCost,undefined);
 assert.equal(client.clientEmail,undefined);
 if(process.argv.includes("--load")){
   const routes=[["health",""],["destinations",consultant],["agency",consultant],
     ["proposals",consultant],[path,""]];
   for(const concurrency of [1,5,15]){
     const samples=[];
     const start=performance.now();
     const count=concurrency===1?25:concurrency*15;
     await Promise.all(Array.from({length:concurrency},async(_,worker)=>{
       for(let i=worker;i<count;i+=concurrency){
         const [route,auth]=routes[i%routes.length];
         const before=performance.now();
         const res=await request(route,"GET",undefined,auth);
         assert.ok(await res.json());
         samples.push(performance.now()-before);
       }
     }));
     const elapsed=performance.now()-start;
     samples.sort((a,b)=>a-b);
     assert.equal(samples.length,count);
     const percentile=p=>Math.round(samples[Math.ceil(p*count)-1]);
     console.log(JSON.stringify({concurrency,count,rps:+(1000*count/elapsed).toFixed(1),
       p50ms:percentile(.5),p95ms:percentile(.95),maxMs:percentile(1)}));
   }
 }
 await request(path,"PATCH",{status:"Changes Requested",revision:1,feedback:"Later arrival"});
 await request(manage,"PUT",{...input,revision:2,clientEmail:"another@example.org"},consultant,409);
 await request(manage,"PUT",{...input,revision:2},consultant);
 const update=(data,status=200)=>request(manage,"PATCH",data,consultant,status);
 await update({action:"publish",revision:3});
 await request(path,"PATCH",{status:"Approved",revision:1},"",409);
 await request(path,"PATCH",{status:"Approved",revision:4});
 await request(manage,"PUT",{...input,revision:5},consultant,409);
 await update({action:"book",revision:5});
 const deposit={date:"2025-02-02",amount:100,reference:"deposit"};
 await update({action:"payment",revision:6,payment:deposit});
 await update({action:"payment",revision:7,payment:deposit},400);
 await update({action:"payment",revision:7,payment:{...deposit,amount:200,reference:"final"}});
 await request(path+"/pdf?invoice","GET",undefined,"",404);
 for(const [suffix,auth] of [["/pdf",""],["/pdf?invoice",consultant]]){
   const pdf=await request(path+suffix,"GET",undefined,auth);
   assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString(),"%PDF-");
 }
 assert.equal((await (await request(manage+"?history","GET",undefined,admin)).json()).length,8);
 await request("auth/password-reset","POST",{email:staff.email});
 const token=mail.at(-1).text.match(/token=([a-zA-Z0-9_-]+)/)[1];
 staff.password=randomUUID();
 await request("auth/password-reset","POST",{password:staff.password,token});
 await request("auth/password-reset","POST",{password:staff.password,token},"",400);
 await request("auth/me","GET",undefined,consultant,401);
 const fresh=await login();
 await request("auth/change-password","POST",{currentPassword:staff.password,newPassword:password},fresh);
 await request("auth/me","GET",undefined,fresh,401);
 staff.password=password;
 const active=await login();
 for(const isActive of [false,true])await request("admin/team/"+member.id,"PATCH",{isActive},admin);
 await request("auth/me","GET",undefined,active,401);
 console.log("HTTP workflow passed: staff, roles, inquiry, proposal revisions, approvals, payments, PDFs, recovery, revocation. Captured emails:",mail.length);
 server.close();await app.close();await db.close();
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
