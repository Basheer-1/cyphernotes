// Pure shared validation also runs inside the contact Edge Function.
export {
  contactTopics,
  readContact,
} from "../../../supabase/functions/_shared/contact-validation";
export type {
  ContactTopic,
  ContactState,
} from "../../../supabase/functions/_shared/contact-validation";
