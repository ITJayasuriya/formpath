import { defineFlow, type AnswersFor } from "@formpath-internal/core";

export const definition = defineFlow({
  id: "packed",
  version: 1,
  steps: [
    {
      id: "start",
      title: "Start",
      fields: [
        {
          id: "role",
          label: "Role",
          kind: "choice",
          options: ["repair", "welcome"],
          required: true,
        },
      ],
    },
    {
      id: "details",
      title: "Details",
      fields: [
        {
          id: "details",
          label: "Details",
          kind: "text",
          visibleWhen: { op: "equals", field: "role", value: "repair" },
        },
      ],
    },
  ],
});
export const answers: AnswersFor<typeof definition> = {
  role: "welcome",
  details: "Hidden",
};
// @ts-expect-error packed declarations must retain literal choice values
const invalid: AnswersFor<typeof definition> = { role: "invented" };
void invalid;
