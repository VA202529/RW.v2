import assert from "node:assert/strict";
import { after, mock, test } from "node:test";

const actor = "00000000-0000-4000-8000-000000000001";
let admin, gateway, availability;
const calls = [];
globalThis.Deno = { serve(fn) { if (gateway) availability = fn; else gateway = fn; }, env: { get() {} } };
after(() => delete globalThis.Deno);
mock.module("../supabase/functions/_shared/auth.ts",{
  namedExports:{ requireAdmin:async()=>admin?actor:null,authUserId:async()=>null },
});
mock.module("../supabase/functions/_shared/supabase.ts",{
  namedExports:{serviceClient:()=>({
    async rpc(name,input){
      calls.push([name,input]);
      if(name==="rwcutzz_reserve_ai_request")return {data:true};
      if(name==="rwcutzz_preview_tactical_planning")return {data:{status:200,preview_id:actor}};
      if(name==="rwcutzz_available_slots")return {data:{status:200,slots:[{starts_at:"2030-01-03T11:00:00Z"}]}};
      if(name==="rwcutzz_apply_tactical_planning")return {data:{status:200,code:"APPLIED",preview_id:actor}};
      throw Error("Unexpected RPC");
    },
    from(table){
      if(table==="services"){
        const chain={select:()=>chain,eq:()=>chain,order:()=>chain,limit:async()=>({data:[{id:actor,name:"Synthetische coupe"}]})};
        return chain;
      }
      return {insert:()=>({select:()=>({single:async()=>({data:{id:actor}})}),then(resolve){resolve({});}})};
    },
  })},
});
await import("../supabase/functions/ai-gateway/index.ts");
await import("../supabase/functions/admin-manage-availability/index.ts");
const post=(handler,payload)=>handler(new Request("http://localhost",{method:"POST",body:JSON.stringify(payload)}));

test("AI can create actor-bound preview but requires explicit separate confirmation",async()=>{
  admin=true;
  calls.length=0;
  const response=await post(gateway,{mode:"ADMIN_AI",message:"Open morgen van 10:00 tot 18:00"});
  assert.equal(response.status,200);
  const {planning_preview:preview}=await response.json();
  assert.ok(preview.confirmation_token);
  const previewCall=calls.find(([name])=>name==="rwcutzz_preview_tactical_planning")[1];
  assert.equal(previewCall.p_actor,actor);
  assert.notEqual(previewCall.p_token_hash,preview.confirmation_token);
  assert.equal(calls.some(([name])=>name.includes("apply")),false);
  const applied=await post(availability,{action:"apply_tactical_planning_preview",payload:{preview_id:preview.preview_id,
    confirmation_token:preview.confirmation_token,idempotency_key:"synthetic-confirmation",proposal:{action:"anything"}}});
  assert.equal((await applied.json()).code,"APPLIED");
  assert.deepEqual(Object.keys(calls.at(-1)[1]).sort(),["p_actor","p_idempotency_key","p_preview_id","p_token_hash"]);
});
test("nonadmins, public and unknown tools cannot invoke a planning write",async()=>{
  admin=false;
  calls.length=0;
  assert.equal((await post(gateway,{mode:"ADMIN_AI",message:"Sluit morgen"})).status,403);
  assert.equal((await post(availability,{action:"apply_tactical_planning_preview"})).status,403);
  assert.equal((await post(gateway,{mode:"CUSTOMER_PUBLIC_AI",message:"Sluit morgen",requested_tool:"preview_tactical_planning"})).status,400);
  assert.equal((await post(gateway,{mode:"CUSTOMER_AUTHENTICATED_AI",message:"Sluit morgen"})).status,401);
  assert.deepEqual(calls,[]);
  admin=true;
  assert.equal((await post(gateway,{mode:"ADMIN_AI",message:"Sluit morgen",requested_tool:"rwcutzz_apply_tactical_planning"})).status,400);
  assert.deepEqual(calls.map(([name])=>name),["rwcutzz_reserve_ai_request"]);
});

test("an explicit service name reads canonical slots without a planning write",async()=>{
  admin=true;
  calls.length=0;
  const response=await post(gateway,{mode:"ADMIN_AI",message:"Welke tijden zijn 2030-01-03 vrij voor Synthetische coupe?"});
  const result=await response.json();
  assert.equal(response.status,200);
  assert.match(result.answer,/12:00/);
  assert.deepEqual(calls.at(-1),["rwcutzz_available_slots",{
    p_service_id:actor,p_from:"2030-01-03",p_to:"2030-01-03",p_public:false,p_exclude_booking_id:null,
  }]);
});
