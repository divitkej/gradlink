import GradLeapSignIn from "@/components/gradleap/GradLeapSignIn";

export const metadata = {
  title: "Student sign-in · GradLeap",
  description: "Sign in to your GradLeap student account.",
  alternates: { canonical: "/students/sign-in" },
};

/** Sign-in for the student-only pages: "Create an account" goes back to /students. */
export default function StudentsSignIn() {
  return <GradLeapSignIn studentOnly />;
}
