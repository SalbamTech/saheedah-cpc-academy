import { AcademyApp } from "@/src/components/AcademyApp";

export default async function AcademyRoute({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  return <AcademyApp path={`/${slug.join("/")}`} />;
}
