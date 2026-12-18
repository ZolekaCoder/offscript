import { redirect } from "next/navigation";

/** Old address kept so earlier links still work. */
export default function Moved() {
  redirect("/production");
}
