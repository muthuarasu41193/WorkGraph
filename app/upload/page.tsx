import ResumeUploader from "../../components/resume/ResumeUploader";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";

export default function UploadPage() {
  return (
    <main data-touch-form className="min-h-screen bg-surface">
      <PageContainer width="reading" className="py-8">
        <PageHeader
          title="Upload Your Resume"
          description="Our AI will parse your resume, score it for ATS compatibility, and build your professional profile automatically."
        />
        <ResumeUploader />
      </PageContainer>
    </main>
  );
}
