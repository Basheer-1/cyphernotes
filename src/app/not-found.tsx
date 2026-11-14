import SiteLayout from "./(site)/layout";
import { NotFoundContent } from "@/components/content/not-found-content";

/**
 * Top-level unmatched paths (such as /supportt) otherwise bypass the (site)
 * route group and use Next.js's bare default 404.
 */
export default function NotFound() {
  return (
    <SiteLayout>
      <NotFoundContent />
    </SiteLayout>
  );
}
