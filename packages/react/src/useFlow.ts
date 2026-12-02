import { useForm, useWatch, type FormState } from "react-hook-form";
import { focusTarget } from "./focus.js";
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
} from "react";
import {
  activePath,
  initialState,
  restoreDraft,
  type DraftMigration,
  transition,
  validate,
  type FlowDefinition,
  type FlowEvent,
  type Transition,
  type Answers,
} from "@formpath-internal/core";

/** RHF owns values/interaction; core owns navigation and active validation. */
export function useFlow(definition: FlowDefinition) {
  const form = useForm<Answers>({ defaultValues: {}, shouldUnregister: false });
  const answers = useWatch({
    control: form.control,
    compute: (values: Answers) => values,
  });
  type Navigation = Omit<Transition, "state"> & {
    location: Transition["state"]["location"];
  };
  const [navigation, send] = useReducer(
    (
      previous: Navigation,
      input: { event: FlowEvent; answers: Answers },
    ): Navigation => {
      const { event, answers } = input;
      const next = transition(
        definition,
        { answers, location: previous.location },
        event,
      );
      return {
        location: next.state.location,
        focus: next.focus,
        hiddenFieldIds:
          event.type === "answer"
            ? [...new Set([...previous.hiddenFieldIds, ...next.hiddenFieldIds])]
            : next.hiddenFieldIds,
        errors:
          event.type === "answer"
            ? previous.errors.length && next.state.location.type === "step"
              ? validate(
                  definition,
                  next.state.answers,
                  next.state.location.stepId,
                )
              : []
            : next.errors,
      };
    },
    {
      location: initialState(definition).location,
      errors: [],
      focus: null,
      hiddenFieldIds: [],
    },
  );
  const { getValues, setValue, reset } = form;
  const restore = useCallback(
    (input: unknown, migrate?: DraftMigration) => {
      const restored = restoreDraft(definition, input, migrate);
      if (restored.status === "ready") {
        // Reset replaces RHF values and interaction together; core guards the destination.
        reset(restored.state.answers);
        send({
          event: { type: "open", target: { ...restored.state.location } },
          answers: getValues(),
        });
      }
      return restored;
    },
    [definition, getValues, reset],
  );
  const dispatch = useCallback(
    (event: FlowEvent) => {
      const before = { ...getValues() };
      if (event.type === "answer") {
        if (
          !definition.steps.some((step) =>
            step.fields.some((field) => field.id === event.fieldId),
          )
        ) {
          throw new Error(`Unknown field: ${event.fieldId}`);
        }
        setValue(event.fieldId, event.value, {
          shouldDirty: true,
          shouldTouch: true,
        });
      }
      send({ event, answers: before });
    },
    [definition, getValues, setValue],
  );
  const state = useMemo(
    () => ({ answers, location: navigation.location }),
    [answers, navigation.location],
  );
  const result = useMemo(() => ({ ...navigation, state }), [navigation, state]);
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const focus = result.focus;
    if (!focus) return;
    const id =
      focus.type === "field"
        ? `field-${focus.fieldId}`
        : focus.type === "errors"
          ? "flow-errors"
          : "flow-heading";
    const target = root.current?.querySelector<HTMLElement>(`[id="${id}"]`);
    focusTarget(target);
  }, [result]);
  const interaction: FormState<Answers> = form.formState;
  return {
    ...result,
    interaction,
    dispatch,
    restore,
    root,
    path: activePath(definition, result.state.answers),
  };
}
