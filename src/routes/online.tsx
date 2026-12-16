import { createFileRoute } from "@tanstack/react-router";
import { OnlineBattle } from "@/components/math-dojo/OnlineBattle";

export const Route = createFileRoute("/online")({
  head: () => ({
    meta: [
      { title: "Online Battle — Math Fighting Dojo" },
      {
        name: "description",
        content: "Race a friend online: first correct math answer strikes. Create a battle, share the 4-digit code, fight!",
      },
    ],
  }),
  component: OnlineBattle,
});
