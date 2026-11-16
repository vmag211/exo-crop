// UI copy for the "auth" namespace. Keys are used as t("auth.<key>").
// `es` must have every key of `en` (the type checks it). Placeholders: {email}, {seconds}, {name}, {list}, {count}.

export const en = {
  // ---- meta
  "meta.signin.title": "Sign in",
  "meta.signin.description":
    "An optional account that keeps your fields, your Compare setup and your planting crop.",
  "meta.callback.title": "Signing you in",
  "meta.account.title": "My fields",
  "meta.account.description": "The fields and setups you have saved.",

  // ---- sign-in page
  "signin.eyebrow": "Optional account",
  "signin.title": "Keep your fields between visits",
  "signin.lede":
    "Exo Crop works fully without an account. Sign in only if you want it to remember things for you.",
  "signin.keepsTitle": "With an account you can save",
  "signin.keeps.fields": "Your fields, to open them again in one click",
  "signin.keeps.compare":
    "Your Compare setup: the priorities you raised, your limits and the climate scenario",
  "signin.keeps.plant": "The crop you picked on When to plant",
  "signin.noPassword": "There is no password. We email you a link, and opening it signs you in.",
  "signin.emailLabel": "Your email",
  "signin.emailHint": "We only use it to send you sign-in links.",
  "signin.submit": "Email me a sign-in link",
  "signin.sending": "Sending",
  "signin.withoutAccount": "Continue without an account",
  "signin.error.email": "Enter an email address like name@example.com.",
  "signin.error.failed": "We could not send the link. Wait a minute and try again.",
  "signin.error.offline": "You are offline. Sending a link needs an internet connection.",
  "signin.unconfigured.title": "Sign-in is not available here",
  "signin.unconfigured.body":
    "This copy of Exo Crop is not connected to an account service. Everything else works as usual.",
  "signin.offline.title": "You are offline",
  "signin.offline.body":
    "Signing in needs an internet connection. Everything else in Exo Crop keeps working offline.",
  "signin.sent.title": "Check your email",
  "signin.sent.body":
    "We sent a sign-in link to {email}. Open it in this browser to finish signing in.",
  "signin.sent.spam": "It can take a minute. If you do not see it, look in your spam folder.",
  "signin.sent.resend": "Send the link again",
  "signin.sent.resendIn": "You can send it again in {seconds} s",
  "signin.sent.resent": "We sent a new link.",
  "signin.sent.otherEmail": "Use a different email",
  "signin.signedIn.title": "You are signed in",
  "signin.signedIn.body": "Signed in as {email}.",
  "signin.signedIn.continue": "Go to My fields",
  "signin.signedIn.continueNext": "Continue",

  // ---- callback page
  "callback.wait": "Signing you in",
  "callback.done": "You are signed in. Taking you back",
  "callback.expired.title": "This sign-in link has expired",
  "callback.expired.body":
    "Each link works once and only for a short time. Ask for a new one and open it soon, in this same browser.",
  "callback.failed.title": "We could not finish signing you in",
  "callback.failed.body":
    "This usually means the link was already used, or it was opened in a different browser from the one you asked from. Ask for a new link and open it in this browser.",
  "callback.offline.title": "You are offline",
  "callback.offline.body":
    "Finishing sign-in needs an internet connection. Connect, then open the link again.",
  "callback.unconfigured.title": "Sign-in is not available here",
  "callback.unconfigured.body":
    "This copy of Exo Crop is not connected to an account service. Everything else works as usual.",
  "callback.again": "Ask for a new link",
  "callback.home": "Back to Exo Crop",

  // ---- header account control
  "nav.signIn": "Sign in",
  "nav.menuLabel": "Your account, {email}",
  "nav.signedInAs": "Signed in as",
  "nav.myFields": "My fields",
  "nav.account": "Account",
  "nav.signOut": "Sign out",
  "nav.signingOut": "Signing out",
  "nav.signOutFailed": "Could not sign out. Try again.",

  // ---- My fields page
  "account.eyebrow": "Your account",
  "account.title": "My fields",
  "account.lede": "The fields and setups you saved. Open one to pick up where you left off.",
  "account.loading": "Loading your fields",
  "account.signedOut.title": "Sign in to see your saved fields",
  "account.signedOut.body":
    "An account is optional. It keeps your fields, your Compare setup and your planting crop so you can come back to them.",
  "account.signedOut.cta": "Sign in",
  "account.unconfigured.title": "Saving is not available here",
  "account.unconfigured.body":
    "This copy of Exo Crop is not connected to an account service. You can still use every field without one.",
  "account.offline.title": "You are offline",
  "account.offline.body":
    "Your saved fields will show when you are back online. Everything else keeps working.",
  "account.loadFailed": "We could not load your saved fields.",
  "account.retry": "Try again",
  "account.empty.title": "No saved fields yet",
  "account.empty.body": "Open a field and choose Save field to keep it here.",
  "account.empty.cta": "Find a field",
  "account.count.one": "1 saved field",
  "account.count.other": "{count} saved fields",
  "account.card.open": "Open field",
  "account.card.openCompare": "Open in Compare",
  "account.card.openPlant": "Open in When to plant",
  "account.card.live": "A point you picked",
  "account.card.unknownPlace": "Place not known",
  "account.card.setupOnly": "Setup saved, field not saved",
  "account.card.compareTitle": "Compare setup",
  "account.card.compareNone": "No Compare setup saved",
  "account.card.scenario": "Climate: {name}",
  "account.card.raised": "Raised: {list}",
  "account.card.lowered": "Lowered: {list}",
  "account.card.balanced": "All priorities equal",
  "account.card.limits": "Limits: {list}",
  "account.card.plantTitle": "Planting crop",
  "account.card.plantNone": "No crop picked",
  "account.rename": "Rename",
  "account.renameLabel": "Name for this field",
  "account.renameSave": "Save name",
  "account.renameCancel": "Cancel",
  "account.renamed": "Name saved.",
  "account.renameFailed": "We could not rename it. Try again.",
  "account.remove": "Remove",
  "account.removeConfirm": "Remove {name} from your fields?",
  "account.removeYes": "Remove field",
  "account.removeNo": "Keep it",
  "account.removed": "Removed {name}.",
  "account.undo": "Undo",
  "account.undone": "{name} is back in your fields.",
  "account.undoFailed": "We could not put it back. Try again.",
  "account.removeFailed": "We could not remove it. Try again.",
  "account.section.account": "Account",
  "account.email": "Email",
  "account.signOut": "Sign out",
  "account.delete.title": "Delete my saved data",
  "account.delete.body":
    "Removes every field and setup you saved. Your sign-in stays, and nothing else in Exo Crop changes.",
  "account.delete.button": "Delete my saved data",
  "account.delete.confirm": "Delete every saved field and setup? This cannot be undone.",
  "account.delete.yes": "Yes, delete it all",
  "account.delete.no": "Cancel",
  "account.delete.done": "Your saved data is deleted.",
  "account.delete.failed": "We could not delete your data. Try again.",
};

export const es: Record<keyof typeof en, string> = {
  // ---- meta
  "meta.signin.title": "Entrar",
  "meta.signin.description":
    "Una cuenta opcional que guarda sus campos, su configuración de Comparar y el cultivo que elige para sembrar.",
  "meta.callback.title": "Iniciando su sesión",
  "meta.account.title": "Mis campos",
  "meta.account.description": "Los campos y configuraciones que ha guardado.",

  // ---- sign-in page
  "signin.eyebrow": "Cuenta opcional",
  "signin.title": "Guarde sus campos entre visitas",
  "signin.lede":
    "Exo Crop funciona por completo sin cuenta. Entre solo si quiere que recuerde cosas por usted.",
  "signin.keepsTitle": "Con una cuenta puede guardar",
  "signin.keeps.fields": "Sus campos, para abrirlos de nuevo con un solo clic",
  "signin.keeps.compare":
    "Su configuración de Comparar: las prioridades que subió, sus límites y el escenario climático",
  "signin.keeps.plant": "El cultivo que eligió en Cuándo sembrar",
  "signin.noPassword":
    "No hay contraseña. Le enviamos un enlace por correo; al abrirlo, usted inicia sesión.",
  "signin.emailLabel": "Su correo electrónico",
  "signin.emailHint": "Solo lo usamos para enviarle enlaces para entrar.",
  "signin.submit": "Envíeme un enlace para entrar",
  "signin.sending": "Enviando",
  "signin.withoutAccount": "Continuar sin cuenta",
  "signin.error.email": "Escriba una dirección de correo como nombre@ejemplo.com.",
  "signin.error.failed": "No pudimos enviar el enlace. Espere un minuto e intente de nuevo.",
  "signin.error.offline": "Está sin conexión. Para enviar un enlace se necesita internet.",
  "signin.unconfigured.title": "El inicio de sesión no está disponible aquí",
  "signin.unconfigured.body":
    "Esta copia de Exo Crop no está conectada a un servicio de cuentas. Todo lo demás funciona como siempre.",
  "signin.offline.title": "Está sin conexión",
  "signin.offline.body":
    "Para entrar se necesita internet. Todo lo demás en Exo Crop sigue funcionando sin conexión.",
  "signin.sent.title": "Revise su correo",
  "signin.sent.body":
    "Le enviamos un enlace para entrar a {email}. Ábralo en este mismo navegador para terminar de entrar.",
  "signin.sent.spam": "Puede tardar un minuto. Si no lo ve, revise su carpeta de spam.",
  "signin.sent.resend": "Enviar el enlace de nuevo",
  "signin.sent.resendIn": "Puede volver a enviarlo en {seconds} s",
  "signin.sent.resent": "Le enviamos un enlace nuevo.",
  "signin.sent.otherEmail": "Usar otro correo",
  "signin.signedIn.title": "Ya inició sesión",
  "signin.signedIn.body": "Sesión iniciada como {email}.",
  "signin.signedIn.continue": "Ir a Mis campos",
  "signin.signedIn.continueNext": "Continuar",

  // ---- callback page
  "callback.wait": "Iniciando su sesión",
  "callback.done": "Ya inició sesión. Lo llevamos de regreso",
  "callback.expired.title": "Este enlace para entrar ya venció",
  "callback.expired.body":
    "Cada enlace funciona una sola vez y solo por poco tiempo. Pida uno nuevo y ábralo pronto, en este mismo navegador.",
  "callback.failed.title": "No pudimos terminar de iniciar su sesión",
  "callback.failed.body":
    "Por lo general, esto pasa porque el enlace ya se usó o se abrió en un navegador distinto del que usó para pedirlo. Pida un enlace nuevo y ábralo en este navegador.",
  "callback.offline.title": "Está sin conexión",
  "callback.offline.body":
    "Para terminar de entrar se necesita internet. Conéctese y vuelva a abrir el enlace.",
  "callback.unconfigured.title": "El inicio de sesión no está disponible aquí",
  "callback.unconfigured.body":
    "Esta copia de Exo Crop no está conectada a un servicio de cuentas. Todo lo demás funciona como siempre.",
  "callback.again": "Pedir un enlace nuevo",
  "callback.home": "Volver a Exo Crop",

  // ---- header account control
  "nav.signIn": "Entrar",
  "nav.menuLabel": "Su cuenta, {email}",
  "nav.signedInAs": "Sesión iniciada como",
  "nav.myFields": "Mis campos",
  "nav.account": "Cuenta",
  "nav.signOut": "Cerrar sesión",
  "nav.signingOut": "Cerrando sesión",
  "nav.signOutFailed": "No pudimos cerrar la sesión. Intente de nuevo.",

  // ---- My fields page
  "account.eyebrow": "Su cuenta",
  "account.title": "Mis campos",
  "account.lede":
    "Los campos y configuraciones que guardó. Abra uno para retomar donde lo dejó.",
  "account.loading": "Cargando sus campos",
  "account.signedOut.title": "Entre para ver sus campos guardados",
  "account.signedOut.body":
    "La cuenta es opcional. Guarda sus campos, su configuración de Comparar y su cultivo para sembrar, para que pueda volver a ellos.",
  "account.signedOut.cta": "Entrar",
  "account.unconfigured.title": "Guardar no está disponible aquí",
  "account.unconfigured.body":
    "Esta copia de Exo Crop no está conectada a un servicio de cuentas. Todavía puede usar cada campo sin cuenta.",
  "account.offline.title": "Está sin conexión",
  "account.offline.body":
    "Sus campos guardados aparecerán cuando vuelva a tener conexión. Todo lo demás sigue funcionando.",
  "account.loadFailed": "No pudimos cargar sus campos guardados.",
  "account.retry": "Intentar de nuevo",
  "account.empty.title": "Todavía no hay campos guardados",
  "account.empty.body": "Abra un campo y elija Guardar campo para tenerlo aquí.",
  "account.empty.cta": "Busque un campo",
  "account.count.one": "1 campo guardado",
  "account.count.other": "{count} campos guardados",
  "account.card.open": "Abrir campo",
  "account.card.openCompare": "Abrir en Comparar",
  "account.card.openPlant": "Abrir en Cuándo sembrar",
  "account.card.live": "Un punto que eligió",
  "account.card.unknownPlace": "Lugar desconocido",
  "account.card.setupOnly": "Configuración guardada, campo no guardado",
  "account.card.compareTitle": "Configuración de Comparar",
  "account.card.compareNone": "No hay configuración de Comparar guardada",
  "account.card.scenario": "Clima: {name}",
  "account.card.raised": "Más peso: {list}",
  "account.card.lowered": "Menos peso: {list}",
  "account.card.balanced": "Todas las prioridades iguales",
  "account.card.limits": "Límites: {list}",
  "account.card.plantTitle": "Cultivo para sembrar",
  "account.card.plantNone": "No eligió cultivo",
  "account.rename": "Cambiar nombre",
  "account.renameLabel": "Nombre para este campo",
  "account.renameSave": "Guardar nombre",
  "account.renameCancel": "Cancelar",
  "account.renamed": "Nombre guardado.",
  "account.renameFailed": "No pudimos cambiar el nombre. Intente de nuevo.",
  "account.remove": "Quitar",
  "account.removeConfirm": "¿Quitar {name} de sus campos?",
  "account.removeYes": "Quitar campo",
  "account.removeNo": "Conservarlo",
  "account.removed": "Quitamos {name}.",
  "account.undo": "Deshacer",
  "account.undone": "{name} volvió a sus campos.",
  "account.undoFailed": "No pudimos devolverlo. Intente de nuevo.",
  "account.removeFailed": "No pudimos quitarlo. Intente de nuevo.",
  "account.section.account": "Cuenta",
  "account.email": "Correo",
  "account.signOut": "Cerrar sesión",
  "account.delete.title": "Borrar mis datos guardados",
  "account.delete.body":
    "Quita cada campo y configuración que guardó. Su inicio de sesión se mantiene, y nada más en Exo Crop cambia.",
  "account.delete.button": "Borrar mis datos guardados",
  "account.delete.confirm":
    "¿Borrar todos los campos y configuraciones guardados? No se puede deshacer.",
  "account.delete.yes": "Sí, borrar todo",
  "account.delete.no": "Cancelar",
  "account.delete.done": "Sus datos guardados se borraron.",
  "account.delete.failed": "No pudimos borrar sus datos. Intente de nuevo.",
};
