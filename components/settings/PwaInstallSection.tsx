import { Icon } from "@/components/Icon";
import { isAndroidClient, usePwa } from "@/components/PwaManager";
import { isDesktop } from "@/lib/desktop";
import { PermissionCenter } from "./PermissionCenter";

export function PwaInstallSection() {
  const { installed, canInstall, isIos, updateReady, install, applyUpdate } = usePwa();
  const desktop = isDesktop();

  return (
    <section className="rounded-(--radius-card) card-flat p-4 sm:p-6">
      <h2 className="flex items-center gap-2 font-display text-lg font-bold text-chalk">
        <Icon name="download" size={18} strokeWidth={2} />
        Application
      </h2>

      {installed ? (
        <p className="mt-3 flex items-start gap-2 text-sm leading-relaxed text-chalk-2">
          <Icon name="check" size={16} className="mt-0.5 shrink-0 text-ok" />
          DevNet est installée sur cet appareil. Elle s&apos;ouvre en plein écran,
          comme une application native.
        </p>
      ) : canInstall ? (
        <>
          <p className="mt-2 text-sm leading-relaxed text-chalk-2">
            Installe DevNet pour l&apos;ouvrir en plein écran et la lancer plus vite.
          </p>
          <button
            type="button"
            onClick={() => void install()}
            className="lift-press mt-4 flex h-(--h-tap) items-center justify-center gap-2
              rounded-(--radius-input) border border-signal bg-signal px-5
              text-sm font-bold text-void shadow-sh-2"
          >
            <Icon name="download" size={16} />
            Installer DevNet
          </button>
        </>
      ) : isIos ? (
        <div className="mt-2 text-sm leading-relaxed text-chalk-2">
          <p>Pour installer DevNet sur ton iPhone ou iPad :</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Ouvre cette page dans Safari.</li>
            <li>Appuie sur le bouton Partager.</li>
            <li>Choisis « Sur l&apos;écran d&apos;accueil ».</li>
          </ol>
        </div>
      ) : (
        <p className="mt-2 text-sm leading-relaxed text-chalk-2">
          Ouvre le menu de ton navigateur puis choisis « Installer DevNet » ou
          « Ajouter à l&apos;écran d&apos;accueil ». L&apos;installation est aussi
          proposée automatiquement quand le navigateur le permet.
        </p>
      )}

      {!desktop && !isIos && (
        <p className="mt-3 text-xs leading-relaxed text-chalk-3">
          Version Android installable :{" "}
          <a
            href="/downloads/devnet.apk"
            download="devnet.apk"
            className="font-semibold text-signal underline underline-offset-2"
          >
            télécharger l&apos;APK
          </a>
          .
        </p>
      )}

      {/* Les paquets bureautiques n'ont de sens ni sur Android ni sur iPhone. */}
      {!isIos && !isAndroidClient() && (
        <div className="mt-3 space-y-1 text-xs leading-relaxed text-chalk-3">
          <p>
            Version bureau Linux (.deb) :{" "}
            <a
              href="/downloads/devnet-linux.deb"
              download="devnet-linux.deb"
              className="font-semibold text-signal underline underline-offset-2"
            >
              télécharger le paquet
            </a>
          </p>
          <p>
            Version bureau Windows (.zip, sans installation) :{" "}
            <a
              href="/downloads/devnet-windows-x64.zip"
              download="devnet-windows-x64.zip"
              className="font-semibold text-signal underline underline-offset-2"
            >
              télécharger l&apos;exécutable
            </a>
          </p>
        </div>
      )}

      <PermissionCenter />

      {updateReady && (
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line-2 pt-4">
          <p className="text-sm text-chalk-3">Une nouvelle version est prête.</p>
          <button
            type="button"
            onClick={applyUpdate}
            className="flex h-(--h-tap) items-center justify-center rounded-(--radius-input)
              border border-line-3 bg-surface px-4 text-xs font-bold text-chalk
              hover:border-signal"
          >
            Recharger
          </button>
        </div>
      )}
    </section>
  );
}
