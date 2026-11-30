import { AppLayout } from "./_AppLayout";
import { PreviewEnvironment, PreviewContent } from "./_environment";
import "./_group.css";

/** Real AppLayout, Logo and RecruitingNav copied from Talent Scout.
 * Only auth, routing, theme and network effects are stubbed in sibling files.
 */
export function Current() {
  return (
    <PreviewEnvironment>
      <AppLayout><PreviewContent /></AppLayout>
    </PreviewEnvironment>
  );
}
