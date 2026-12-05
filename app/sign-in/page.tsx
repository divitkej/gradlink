import GradLeapSignIn from "@/components/gradleap/GradLeapSignIn";

export const metadata = {
  title: "Sign in · GradLeap",
  description: "Sign in to your GradLeap career intelligence dashboard.",
  alternates: { canonical: "/sign-in" },
};

export default function SignIn() {
  return <GradLeapSignIn />;
}
