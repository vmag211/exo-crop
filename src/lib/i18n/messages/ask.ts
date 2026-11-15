// UI copy for the "ask" namespace. Keys are used as t("ask.<key>").
// `es` must have every key of `en` (the type checks it). Placeholders: {name}.

export const en = {
  // AskView
  heading: "Ask Exo Crop",
  "lede.live": "Questions about this spot, answered in plain words from the NASA and USDA data Exo Crop read for it.",
  "lede.field": "Questions about {name}, answered in plain words from the NASA and USDA data Exo Crop holds for it.",
  "suggested.heading": "Suggested questions",
  conversation: "Conversation",
  clear: "Clear",
  "empty.live": "Ask about this spot",
  "empty.field": "Ask about {name}",
  "empty.hint": "Pick a suggested question, or type your own below.",
  "note.main": "Answers use only Exo Crop’s numbers for {place}. Advice only: you and your {agent} make the call.",
  "note.spot": "this spot",
  "note.field": "this field",
  "agent.extension": "extension agent",
  "agent.agronomist": "local agronomist",

  // Composer
  "composer.label": "Ask your own question",
  "composer.characters": " characters",
  "composer.placeholder": "For example: how do dry spells affect my field?",
  "composer.answering": "Answering",
  "composer.ask": "Ask",
  "composer.hint": "Enter sends, Shift and Enter start a new line.",
  "composer.offline": "You are offline. Typed questions need internet; any saved questions on the left still work.",

  // Suggestions
  "saved.heading": "Saved for your field",
  "saved.note": "{label}. Works without internet.",
  "live.heading.spot": "Questions for this spot",
  "live.heading": "Ask live",
  "live.note.spot": "Answered live from this spot's data. Needs internet; there are no saved answers here.",
  "live.note": "These need internet.",
  "live.offline": "You are offline, so these cannot be answered right now.",
  "live.needsInternet": "Needs internet",
  asked: "Already in the conversation",

  // Suggested questions that go to the live route
  "q.bare": "Which months is my field bare?",
  "q.dry": "How have dry spells changed on my field?",
  "q.agent": "What should I check with my extension agent?",
  "q.agronomist": "What should I check with a local agronomist?",
  "q.dryStart": "When does the dry season start here?",
  "q.soil": "Which crop suits this soil?",
  "q.climate": "Which crop suits this climate?",
  "q.rain": "How has rain changed since 2001?",
  "q.forecast": "What do the next 16 days mean for planting?",

  // AnswerCard
  "answer.label": "AI-written from NASA data",
  "tag.live": "Live answer",
  "tag.saved": "Saved answer",
  "sources.none": "No sources came back with this answer.",
  "source.one": "Source",
  "source.other": "Sources",
  newTab: "(opens in a new tab)",
  "matched.same": "Matched the saved question ",
  "matched.sameEnd": ".",
  "matched.near": "Closest saved question: ",
  "matched.nearEnd": ". This is its saved answer, not a new one.",

  // TurnView
  "failure.unavailable": "Live answers are not available right now",
  "failure.failed": "We could not get an answer",
  "failure.noReply": "Live answers did not come back",
  "failure.offline": "You are offline",
  "failure.unknownSpot": "Live answers are not available for this spot yet.",
  "failure.liveNote": "A spot you searched for has no saved answers, so each question needs the live answer service.",
  "failure.kept": "Your question is kept, so you can try again.",
  "failure.unreadable": "The answer came back in a form we could not read. Try a suggested question.",
  typing: "Writing an answer from your field’s data",
  youAsked: "You asked: ",
  retry: "Try again",
};

export const es: Record<keyof typeof en, string> = {
  // AskView
  heading: "Pregunte a Exo Crop",
  "lede.live":
    "Preguntas sobre este lugar, respondidas con palabras sencillas a partir de los datos de la NASA y del USDA que Exo Crop leyó para él.",
  "lede.field":
    "Preguntas sobre {name}, respondidas con palabras sencillas a partir de los datos de la NASA y del USDA que Exo Crop tiene para este campo.",
  "suggested.heading": "Preguntas sugeridas",
  conversation: "Conversación",
  clear: "Borrar",
  "empty.live": "Pregunte sobre este lugar",
  "empty.field": "Pregunte sobre {name}",
  "empty.hint": "Elija una pregunta sugerida o escriba la suya abajo.",
  "note.main":
    "Las respuestas usan solo los números de Exo Crop para {place}. Es solo una guía: usted y su {agent} toman la decisión.",
  "note.spot": "este lugar",
  "note.field": "este campo",
  "agent.extension": "técnico de extensión agrícola",
  "agent.agronomist": "agrónomo local",

  // Composer
  "composer.label": "Haga su propia pregunta",
  "composer.characters": " caracteres",
  "composer.placeholder": "Por ejemplo: ¿cómo afectan los períodos secos a mi campo?",
  "composer.answering": "Respondiendo",
  "composer.ask": "Preguntar",
  "composer.hint": "Enter envía; Mayús y Enter inician una línea nueva.",
  "composer.offline":
    "Usted no tiene conexión. Las preguntas escritas necesitan internet; las preguntas guardadas de la izquierda siguen funcionando.",

  // Suggestions
  "saved.heading": "Guardadas para su campo",
  "saved.note": "{label}. Funciona sin internet.",
  "live.heading.spot": "Preguntas para este lugar",
  "live.heading": "Pregunte en vivo",
  "live.note.spot":
    "Se responden en vivo con los datos de este lugar. Necesitan internet; aquí no hay respuestas guardadas.",
  "live.note": "Estas necesitan internet.",
  "live.offline": "Usted no tiene conexión, así que no se pueden responder ahora.",
  "live.needsInternet": "Necesita internet",
  asked: "Ya está en la conversación",

  // Suggested questions that go to the live route
  "q.bare": "¿En qué meses queda mi campo con el suelo desnudo?",
  "q.dry": "¿Cómo han cambiado los períodos secos en mi campo?",
  "q.agent": "¿Qué debería consultar con mi técnico de extensión agrícola?",
  "q.agronomist": "¿Qué debería consultar con un agrónomo local?",
  "q.dryStart": "¿Cuándo empieza aquí la época seca?",
  "q.soil": "¿Qué cultivo se adapta a este suelo?",
  "q.climate": "¿Qué cultivo se adapta a este clima?",
  "q.rain": "¿Cómo ha cambiado la lluvia desde 2001?",
  "q.forecast": "¿Qué significan los próximos 16 días para la siembra?",

  // AnswerCard
  "answer.label": "Escrito por IA con datos de la NASA",
  "tag.live": "Respuesta en vivo",
  "tag.saved": "Respuesta guardada",
  "sources.none": "Esta respuesta no trajo fuentes.",
  "source.one": "Fuente",
  "source.other": "Fuentes",
  newTab: "(se abre en una pestaña nueva)",
  "matched.same": "Coincide con la pregunta guardada ",
  "matched.sameEnd": ".",
  "matched.near": "Pregunta guardada más cercana: ",
  "matched.nearEnd": ". Esta es su respuesta guardada, no una nueva.",

  // TurnView
  "failure.unavailable": "Las respuestas en vivo no están disponibles ahora",
  "failure.failed": "No pudimos obtener una respuesta",
  "failure.noReply": "Las respuestas en vivo no llegaron",
  "failure.offline": "Usted no tiene conexión",
  "failure.unknownSpot": "Las respuestas en vivo aún no están disponibles para este lugar.",
  "failure.liveNote":
    "Un lugar que usted buscó no tiene respuestas guardadas, así que cada pregunta necesita el servicio de respuestas en vivo.",
  "failure.kept": "Su pregunta se conserva, así que puede intentarlo de nuevo.",
  "failure.unreadable":
    "La respuesta llegó en un formato que no pudimos leer. Pruebe una pregunta sugerida.",
  typing: "Escribiendo una respuesta con los datos de su campo",
  youAsked: "Usted preguntó: ",
  retry: "Intentar de nuevo",
};
