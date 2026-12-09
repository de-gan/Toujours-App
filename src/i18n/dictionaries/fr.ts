import type { Dictionary } from "./en";

/**
 * Chaînes d’interface en français.
 * Typographie : apostrophe typographique (’), espace insécable ( )
 * avant ; : ! ? et à l’intérieur des « ».
 */
const fr: Dictionary = {
  meta: {
    appName: "Toujours",
    description: "Un endroit privé, rien que pour vous deux.",
    concept: "L’art de nous",
    conceptLines: ["L’art", "de nous"],
    tagline: "Chaque instant, gardé.",
  },
  nav: {
    label: "Principal",
    home: "Accueil",
    memories: "Souvenirs",
    letters: "Lettres",
    together: "Ensemble",
    surprises: "Surprises",
    settings: "Réglages",
  },
  common: {
    skipToContent: "Aller au contenu",
    loading: "Chargement…",
    language: "Langue",
    switchTo: "Read in English",
    close: "Fermer",
    today: "Aujourd’hui",
    notBuiltTitle: "Pas encore ouvert",
    notBuiltBody: "Cette partie de Toujours est encore en construction.",
  },
  errors: {
    title: "Cette page ne s’est pas chargée",
    body: "Vérifiez votre connexion, puis réessayez.",
    retry: "Réessayer",
    notFoundTitle: "Il n’y a rien sur cette page",
    notFoundBody: "Le lien est peut-être ancien, ou la page a été déplacée.",
    backHome: "Aller à l’accueil",
  },
  pages: {
    homeIntro: "Chaque instant, gardé.",
    memoriesIntro: "Photographies, films et dessins, gardés ensemble.",
    lettersIntro: "Des mots l’un pour l’autre, certains à ouvrir plus tard.",
    togetherIntro: "Humeurs, projets, et la distance entre vous.",
    surprisesIntro: "Préparées en secret, révélées le moment venu.",
    settingsIntro: "Votre compte, votre langue et vos notifications.",
  },
  media: {
    photo: "Photographie",
    video: "Vidéo",
    drawing: "Dessin",
    unavailable: "Cette photo n’a pas pu être chargée.",
    play: "Lire la vidéo",
    untitledAlbum: "Album sans titre",
    items: { one: "{count} souvenir", other: "{count} souvenirs" },
  },
  seal: {
    sealed: "Scellé",
    sealedUntil: "Scellé jusqu’au {date}",
    open: "Ouvrir",
  },
  units: {
    days: { one: "{count} jour", other: "{count} jours" },
  },
  design: {
    title: "Système de design",
    intro: "Jetons, typographie et composants de Toujours. Visible en développement uniquement.",
    palette: "Palette",
    paletteBody:
      "Les tons moyens servent aux aplats, aux filets et aux grands caractères. Pour le texte, une variante plus foncée de la même teinte est utilisée.",
    type: "Typographie",
    layout: "Mise en page",
    layoutBody:
      "Quatre colonnes sur téléphone, six sur tablette, douze à partir de 1024 px. Le texte s’aligne sur un seul bord gauche.",
    components: "Composants",
    media: "Photographie",
    mediaBody:
      "Des plaques remplacent les photographies tant qu’aucun média réel n’existe. Chacune garde les proportions et le cadrage de la photo.",
    motion: "Mouvement",
    partnerInks: "Les encres de chacun",
    partnerInksBody:
      "Chacun de vous écrit avec sa propre encre. Elle montre qui a écrit quoi, jamais qui compte le plus.",
    specimenDisplay: "Quarante-deux jours avant Lyon",
    specimenQuote: "Avec toi, même un mardi ordinaire ressemble à une destination.",
    specimenLetter:
      "Ce matin, j’ai retrouvé dans mon manteau le billet de notre premier voyage en train. Il est froissé, l’encre a pâli, et j’ai décidé que c’était la chose la plus précieuse que je possède.",
    specimenSignature: "À toi, toujours",
    specimenCaption: "Quai Saint-Antoine, après la pluie",
    buttonPrimary: "Envoyer la lettre",
    buttonSecondary: "Enregistrer le brouillon",
    buttonQuiet: "Annuler",
    buttonDanger: "Supprimer le souvenir",
    fieldLabel: "Titre",
    fieldHint: "Affiché au-dessus de la photo.",
    fieldPlaceholder: "Un nom pour ce souvenir…",
    fieldError: "Ajoutez un titre avant d’enregistrer.",
    toastShow: "Afficher une notification",
    toastMessage: "Lettre enregistrée comme brouillon",
    emptyTitle: "Aucune lettre pour l’instant",
    emptyBody: "Écrivez la première. Vous pouvez programmer son arrivée.",
    emptyAction: "Écrire une lettre",
    dialogOpen: "Supprimer un souvenir",
    dialogTitle: "Supprimer ce souvenir ?",
    dialogBody: "Le souvenir disparaît pour vous deux. La photo reste dans votre espace.",
    dialogConfirm: "Supprimer le souvenir",
    dialogCancel: "Le garder",
    surpriseTitle: "Quelque chose pour toi",
    surpriseBody: "Préparé à l’avance, et prêt maintenant.",
    replay: "Sceller à nouveau",
  },
};

export default fr;
