export const COMPANION_QUEST = "companion_signal";

export const companionNodes = {
  companion_signal_offer: {
    speaker: "lumi",
    text: "Beep! Want to make a companion of your own? I need two spare parts from the south approach before the workshop is ready.",
    choices: [
      { text: "I’ll bring back the spare parts.", next: "companion_signal_accept" },
      { text: "Not right now.", next: "companion_signal_decline" }
    ]
  },
  companion_signal_accept: {
    speaker: "lumi",
    text: "I'll mark the approach. Pick up both parts, then bring them back to me.",
    event: { questStart: COMPANION_QUEST }, end: true
  },
  companion_signal_decline: { speaker: "lumi", text: "I’ll keep listening for them.", end: true },
  companion_signal_mid: { speaker: "lumi", text: "The spare parts are south of the plaza. Follow the mark when you're ready.", end: true },
  companion_signal_complete: {
    speaker: "lumi",
    text: "Thanks! The workshop is ready. Pick a form, give your companion a name, and let them find their stride beside you.",
    end: true
  }
};
