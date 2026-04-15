import { redirect } from "next/navigation";

// La racine redirige vers le dashboard
export default function Home() {
  redirect("/dashboard");
}
