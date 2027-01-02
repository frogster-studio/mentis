import type { Metadata } from "next";

import { PUBLISHER } from "@/lib/publisher";
import { ROUTES } from "@/lib/routes";

const LAST_UPDATED = "2 janvier 2027";

const COLLECTED_DATA = [
  {
    label: "Adresse e-mail",
    detail: "L'adresse du compte Apple ou Google transmise lors de la connexion.",
  },
  {
    label: "Nom",
    detail:
      "Le nom transmis par le fournisseur de connexion ; il sert uniquement à proposer un pseudo par défaut.",
  },
  {
    label: "Identifiant utilisateur",
    detail:
      "L'identifiant du compte chez Supabase, également utilisé comme identifiant client chez RevenueCat.",
  },
  {
    label: "Identifiant d'appareil",
    detail:
      "Un identifiant aléatoire (UUID) créé à l'installation de l'application, qui rattache les statistiques de jeu à leur point de départ. Ce n'est jamais un identifiant matériel.",
  },
  {
    label: "Historique d'achat",
    detail: "L'état de l'abonnement Mentis Premium, transmis par RevenueCat.",
  },
  {
    label: "Contenu de jeu",
    detail:
      "Le pseudo, les scores, les résultats des sessions et des tentatives, ainsi que les réponses saisies en compétition.",
  },
];

const PROCESSORS = [
  {
    name: "Supabase",
    role: "Authentification et base de données",
    region: "Francfort, Union européenne",
  },
  {
    name: "Railway",
    role: "Hébergement de l'API de l'application",
    region: "EU West (Amsterdam, Pays-Bas)",
  },
  {
    name: "Vercel",
    role: "Hébergement de ce site vitrine",
    region: "Aucune donnée de compte ne lui est transmise",
  },
  {
    name: "Sentry",
    role: "Rapports d'erreur de l'application",
    region: "Francfort, Union européenne",
  },
  {
    name: "RevenueCat",
    role: "État de l'abonnement Mentis Premium",
    region:
      "États-Unis, transfert encadré par les clauses contractuelles types de la Commission européenne",
  },
  {
    name: "Apple",
    role: "Connexion « Se connecter avec Apple » et paiement de l'abonnement",
    region: "Selon la politique de confidentialité d'Apple",
  },
  {
    name: "Google",
    role: "Connexion « Continuer avec Google » et paiement de l'abonnement",
    region: "Selon la politique de confidentialité de Google",
  },
];

const RIGHTS = [
  { text: "Droit d'accès : obtenir la liste des données liées à votre compte." },
  {
    text: "Droit de rectification : corriger une donnée inexacte, le pseudo se change dans l'application.",
  },
  {
    text: "Droit à l'effacement : supprimer le compte dans l'application ou en écrivant à l'adresse de support.",
    link: {
      lead: "La marche à suivre, dans les deux cas :",
      href: ROUTES.deleteAccount,
      label: "supprimer mon compte",
    },
  },
  { text: "Droit à la portabilité : recevoir vos données dans un format lisible par machine." },
  {
    text: "Droit d'opposition : vous opposer à un traitement pour un motif tenant à votre situation.",
  },
];

export const metadata: Metadata = {
  title: "Politique de confidentialité — Mentis",
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-16 px-6 py-24">
      <section className="flex flex-col gap-6">
        <h1 className="text-4xl">Politique de confidentialité</h1>
        <p className="text-lg text-zinc-600">
          Comment l'application Mentis traite les données de ses joueurs.
        </p>
        <p className="text-sm text-zinc-500">Dernière mise à jour : {LAST_UPDATED}</p>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-lg">Responsable du traitement</h2>
        <p className="text-sm text-zinc-600">
          {PUBLISHER.firstName} {PUBLISHER.lastName}, {PUBLISHER.legalStatus.toLowerCase()} exerçant
          sous le nom commercial « {PUBLISHER.tradeName} », {PUBLISHER.address}. Pour toute question
          ou toute demande relative à vos données :{" "}
          <a href={`mailto:${PUBLISHER.email}`} className="text-sky-600 hover:underline">
            {PUBLISHER.email}
          </a>
          .
        </p>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-lg">Jouer sans compte</h2>
        <p className="text-sm text-zinc-600">
          Mentis se joue sans compte. Les statistiques de jeu restent alors sur l'appareil et ne
          sont transmises que si vous créez un compte et acceptez explicitement de les transférer
          vers lui. Deux prestataires reçoivent tout de même des données techniques, rattachées à un
          identifiant aléatoire : Sentry, pour les rapports d'erreur décrits plus bas, et
          RevenueCat, pour afficher l'offre d'abonnement.
        </p>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-lg">Données collectées avec un compte</h2>
        <p className="text-sm text-zinc-600">
          Toutes les données ci-dessous sont liées à votre compte et servent uniquement au
          fonctionnement de l'application. Aucune n'est utilisée à des fins de suivi publicitaire,
          vendue ou partagée à des fins commerciales.
        </p>
        <dl className="flex flex-col gap-4 text-sm">
          {COLLECTED_DATA.map((data) => (
            <div key={data.label} className="flex flex-col gap-1">
              <dt className="text-zinc-900">{data.label}</dt>
              <dd className="text-zinc-600">{data.detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-lg">Rapports d'erreur</h2>
        <p className="text-sm text-zinc-600">
          Avec ou sans compte, l'application envoie un rapport à Sentry quand elle plante, se bloque
          ou rencontre une erreur. Elle lui signale aussi chaque session d'utilisation, pour
          connaître la part des sessions sans plantage. Ces données servent uniquement à corriger
          les défauts de l'application.
        </p>
        <p className="text-sm text-zinc-600">
          Un rapport contient l'erreur, le modèle et l'état de l'appareil, les versions du système
          et de l'application, les réglages de langue et de région, les dernières actions techniques
          de l'application, dont les adresses réseau appelées, et un identifiant aléatoire créé à
          l'installation. Si vous êtes connecté, ces adresses peuvent contenir l'identifiant de
          votre compte. L'adresse IP n'est pas enregistrée, mais Sentry en déduit une localisation
          approximative, au niveau de la ville. L'application n'y joint ni vos réponses, ni votre
          pseudo, ni votre adresse e-mail.
        </p>
        <p className="text-sm text-zinc-600">
          Les rapports d'erreur sont supprimés au bout de 90 jours au maximum.
        </p>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-lg">Ni mesure d'audience, ni publicité</h2>
        <p className="text-sm text-zinc-600">
          Mentis n'intègre aucun outil de mesure d'audience et aucune régie publicitaire.
          L'application ne suit pas ses joueurs entre applications ou sites, et ne demande donc
          jamais d'autorisation de suivi.
        </p>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-lg">Sous-traitants et transferts</h2>
        <p className="text-sm text-zinc-600">
          Les prestataires suivants traitent des données pour le compte de Mentis, chacun dans son
          rôle. Les données sont hébergées dans l'Union européenne, à la seule exception de
          RevenueCat.
        </p>
        <dl className="flex flex-col gap-4 text-sm">
          {PROCESSORS.map((processor) => (
            <div key={processor.name} className="flex flex-col gap-1">
              <dt className="text-zinc-900">{processor.name}</dt>
              <dd className="text-zinc-600">
                {processor.role} — {processor.region}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-lg">Conservation et suppression</h2>
        <p className="text-sm text-zinc-600">
          Les données d'un compte sont conservées tant que ce compte existe. La suppression se fait
          dans l'application, depuis l'écran Compte, bouton « Supprimer mon compte » : elle est
          immédiate, irréversible, et efface l'ensemble des données côté serveur. Les rapports
          d'erreur déjà envoyés à Sentry restent conservés jusqu'à leur expiration, 90 jours au
          maximum.
        </p>
        <p className="text-sm text-zinc-600">
          Le classement public affiche uniquement le pseudo et les totaux de la saison, y compris
          aux visiteurs non connectés.
        </p>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-lg">Vos droits</h2>
        <ul className="flex flex-col gap-3 text-sm text-zinc-600">
          {RIGHTS.map((right) => (
            <li key={right.text}>
              {right.text}
              {right.link ? (
                <>
                  {" "}
                  {right.link.lead}{" "}
                  <a href={right.link.href} className="text-sky-600 hover:underline">
                    {right.link.label}
                  </a>
                  .
                </>
              ) : null}
            </li>
          ))}
        </ul>
        <p className="text-sm text-zinc-600">
          Ces droits s'exercent dans l'application ou en écrivant à{" "}
          <a href={`mailto:${PUBLISHER.email}`} className="text-sky-600 hover:underline">
            {PUBLISHER.email}
          </a>
          . Si une réponse ne vous satisfait pas, vous pouvez adresser une réclamation à la
          Commission nationale de l'informatique et des libertés (CNIL),{" "}
          <a href="https://www.cnil.fr" className="text-sky-600 hover:underline">
            www.cnil.fr
          </a>
          .
        </p>
      </section>

      <section className="flex flex-col gap-6">
        <h2 className="text-lg">Âge des joueurs</h2>
        <p className="text-sm text-zinc-600">
          Jouer sans compte n'est soumis à aucune condition d'âge. La création d'un compte est
          réservée aux personnes de 15 ans ou plus ; en dessous de cet âge, elle requiert
          l'autorisation du titulaire de l'autorité parentale.
        </p>
      </section>
    </main>
  );
}
