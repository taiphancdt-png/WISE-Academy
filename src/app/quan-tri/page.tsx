import type { Metadata } from "next";
import AdminClient from "@/components/AdminClient";

// Staff-only admin page: certificates (add, edit, Excel/CSV import, images) and the website's form submissions.
export const metadata: Metadata = {
  title: "Quản trị | WISE Academy",
  robots: { index: false, follow: false, nocache: true },
};

export default function AdminPage() {
  return (
    <div className="bg-[#F8F9FA] min-h-[70vh] px-4 sm:px-8 xl:px-12 pt-28 pb-16" translate="no">
      <div className="max-w-6xl mx-auto">
        <AdminClient />
      </div>
    </div>
  );
}
