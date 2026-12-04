import { defineFlow } from "@formpath-internal/core";

export const volunteer = defineFlow({
  id: "repair-volunteer",
  version: 1,
  steps: [
    {
      id: "role",
      title: "Choose your role",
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
      id: "skills",
      title: "Your repair skills",
      visibleWhen: { op: "equals", field: "role", value: "repair" },
      fields: [
        { id: "skills", label: "Repair skills", kind: "text", required: true },
      ],
    },
    {
      id: "availability",
      title: "Choose your session",
      fields: [
        {
          id: "session",
          label: "Session",
          kind: "choice",
          options: ["morning", "afternoon"],
          required: true,
        },
      ],
    },
  ],
});

export const optionLabels: Record<string, string> = {
  repair: "Repair items",
  welcome: "Welcome visitors",
  morning: "Morning",
  afternoon: "Afternoon",
};
