"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/staff";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/components/staff/action-form";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (form:FormData,key:string) => String(form.get(key)??"").trim();
const refresh = () => { revalidatePath("/admin/support"); revalidatePath("/support"); };

export async function reviewSupportClaim(
 _state:ActionState, form:FormData,
):Promise<ActionState>{
 await requireAdmin();
 const id=text(form,"id"), decision=text(form,"decision"), reason=text(form,"reason");
 if(!uuid.test(id) || !["verified","rejected"].includes(decision) ||
   reason.length<8 || reason.length>500)
  return {error:"Select a valid decision and enter a review explanation (8–500 characters)."};
 if(decision==="verified" && form.get("bank_checked")!=="yes")
  return {error:"Before marking verified, independently match the transfer in the actual bank statement."};
 const db=await createClient();
 const {error}=await db.rpc("admin_review_support_claim",{
   p_id:id,p_status:decision,p_reason:reason,
 });
 if(error) return {error:"Review was not saved. Refresh; this claim may have been decided already."};
 refresh();
 return {success:decision==="verified"?
   "Bank-confirmed contribution recorded. Public recognition appears only if the supporter opted in.":
   "Unverified claim rejected. No public supporter credit was given."};
}

export async function manageSupportMethod(
 _state:ActionState,form:FormData,
):Promise<ActionState>{
 await requireAdmin();
 const action=text(form,"operation");
 const id=text(form,"id");
 const label=text(form,"label");
 const recipient=text(form,"recipient");
 const identifier=text(form,"identifier");
 const instructions=text(form,"instructions");
 const reason=text(form,"reason");
 const order=Number(text(form,"order")||"0");
 const enabled=form.get("enabled")==="yes";
 if(!["add","update","disable"].includes(action) ||
   (action!=="add"&&!uuid.test(id)) ||
   reason.length<8 || reason.length>500 || !Number.isInteger(order) ||
   Math.abs(order)>1000) return {error:"Check the method operation, order and review reason."};
 if(action!=="disable" && (label.length<3 || label.length>100 ||
   recipient.length<3 || recipient.length>120 ||
   identifier.length<5 || identifier.length>160 ||
   instructions.length>700))
   return {error:"Check payment method label, beneficiary, account details and instructions."};
 const db=await createClient();
 const {error}=await db.rpc("admin_manage_support_method",{
  p_action:action,p_id:action==="add"?null:id,
  p_label:label,p_recipient:recipient,p_identifier:identifier,
  p_instructions:instructions,p_enabled:enabled,p_order:order,p_reason:reason,
 });
 if(error) return {error:"Method not saved. Check your permissions and field values."};
 refresh();
 return {success:action==="disable"?
  "Payment method disabled for new contributions; past records preserved.":
  "Payment method saved. Public support options refreshed."};
}

export async function changeSupportVisibility(
 _state:ActionState, form:FormData,
):Promise<ActionState>{
 await requireAdmin();
 const id=text(form,"id"),reason=text(form,"reason");
 const publicName=form.get("public_name")==="yes";
 const publicAmount=publicName && form.get("public_amount")==="yes";
 if(!uuid.test(id) || reason.length<8 || reason.length>500)
  return {error:"Enter a valid support record and reason for the publicity change."};
 const db=await createClient();
 const {error}=await db.rpc("admin_change_support_visibility",{
  p_id:id,p_public_name:publicName,p_public_amount:publicAmount,p_reason:reason,
 });
 if(error)return {error:"Unable to change public recognition. Only confirmed contributions can be changed."};
 refresh();
 return {success:"Public recognition updated. The supporter wall was refreshed."};
}
