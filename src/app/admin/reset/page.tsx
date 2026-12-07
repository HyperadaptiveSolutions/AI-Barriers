import ResetForm from "./ResetForm";
import "../admin.css";

export const metadata = { title: "Reset password · Finding the ROI in AI", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function ResetPage() {
  return <ResetForm />;
}
