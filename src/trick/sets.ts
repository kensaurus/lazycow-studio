/** FILE: src/trick/sets.ts. PURPOSE: The sets by the names in shared/tricks.json, for the render (index.tsx) and the page (preview.tsx). */
import type React from "react";
import { Board } from "./Board";
import { Capsule } from "./Capsule";
import { Collage } from "./Collage";
import type { SetProps } from "./kit";
import { Museum } from "./Museum";
import { Record as Player } from "./Record";
import { Through } from "./Through";

export const SETS: { [name: string]: React.FC<SetProps> } = { capsule: Capsule, museum: Museum, through: Through, board: Board, record: Player, collage: Collage };
