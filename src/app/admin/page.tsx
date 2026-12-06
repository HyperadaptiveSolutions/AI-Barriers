import AdminPanel from "./AdminPanel";
import "./admin.css";

export const metadata = { title: "Admin · Finding the ROI in AI", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function AdminPage() {
  return <AdminPanel />;
}
