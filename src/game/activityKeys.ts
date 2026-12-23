import type { RoundActivity } from "../logic/progress.ts";

export const ACTIVITY_SCENE: Record<RoundActivity, string> = {
  varazsszo: "Varazsszo",
  "melyik-szo": "MelyikSzo",
  kincskereso: "Kincskereso",
};

export const ACTIVITY_ICON: Record<RoundActivity, string> = {
  varazsszo: "varazsszo",
  "melyik-szo": "melyik",
  kincskereso: "kincskereso",
};

export const ACTIVITY_LABEL_HU: Record<RoundActivity, string> = {
  varazsszo: "Varázsszó",
  "melyik-szo": "Melyik szó?",
  kincskereso: "Kincskereső",
};

export const ACTIVITY_INTRO_CLIP: Record<RoundActivity, string> = {
  varazsszo: "ui:intro_varazsszo",
  "melyik-szo": "ui:intro_melyik",
  kincskereso: "ui:intro_kincskereso",
};
