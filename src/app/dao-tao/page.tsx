import TrainingClient from "@/components/TrainingClient";
import coursesData from "@/data/courses.json";
import type { Course } from "@/types";
import { SITE_URL, jsonLd, metaDescription, pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Đào tạo Lean doanh nghiệp: 5S, Kaizen, TPM | WISE Academy",
  description:
    "Đào tạo Lean thực chiến cho doanh nghiệp: hơn 35 chuyên đề 5S, Kaizen, TPM/OEE, VSM, SMED, cân bằng chuyền, Lean Leadership và Lean 4.0, huấn luyện tại hiện trường.",
  path: "/dao-tao",
});

export default function TrainingPage() {
  const courses = coursesData as Course[];
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={jsonLd({
          "@context": "https://schema.org",
          "@type": "ItemList",
          itemListElement: courses.map((c, i) => ({
            "@type": "ListItem",
            position: i + 1,
            item: {
              "@type": "Course",
              name: c.title,
              description: metaDescription(c.summary, 250),
              url: `${SITE_URL}/dao-tao#${c.id}`,
              provider: { "@id": `${SITE_URL}/#organization` },
              inLanguage: "vi",
            },
          })),
        })}
      />
      <TrainingClient courses={courses} />
    </>
  );
}
