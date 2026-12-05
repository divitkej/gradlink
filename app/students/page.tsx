import AuthShell from "@/components/gradleap/AuthShell";
import SignUpForm from "@/components/gradleap/SignUpForm";

export const metadata = {
  title: "Student sign-up · GradLeap",
  description: "Create your GradLeap student account with your university email.",
  alternates: { canonical: "/students" },
};

/**
 * Student-only sign-up for other sites to link to. Accounts land in the same
 * database as /sign-up/student; the page just has no way back to the role
 * picker, so the company and college sign-ups are not offered.
 */
export default function StudentsSignUp() {
  return (
    <AuthShell locked>
      <SignUpForm role="student" signInHref="/students/sign-in" />
    </AuthShell>
  );
}
