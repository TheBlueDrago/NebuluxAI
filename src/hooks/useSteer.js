import { useRef } from "react";

// A message sent while the AI is writing never waits (owner, 2026-11-02: "stop making the messages
// queue, make them send immediately"): the AI stops, reads the new message along with what it had
// written so far (steerBlock), and does what it says.
export default function useSteer() {
  const steerRef = useRef("");

  const setSteer = (partial) => {
    steerRef.current = String(partial || "").trim() || "(nothing yet)";
  };
  // Added to the next prompt once, after an interruption.
  const steerBlock = () => {
    const p = steerRef.current;
    steerRef.current = "";
    if (!p) return "";
    return (
      `[You were answering the previous message and had written this so far:\n"""\n${p.slice(-4000)}\n"""\n` +
      `The user interrupted you with the message below. Read it first: if it changes what they want ("do this instead", a correction, a new detail), do what it says now. ` +
      `If it asks for something once you're done ("after you finish…"), finish what you were doing first, then do that too. ` +
      `If it's just a comment or question, answer it and then carry on with what you were doing.]\n\n`
    );
  };

  return { setSteer, steerBlock };
}
