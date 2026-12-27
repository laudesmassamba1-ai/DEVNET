import { FxIcon } from "@/components/flamme/FxIcon";
import { Section } from "@/components/Section";
import { isAndroidClient, usePwa } from "@/components/PwaManager";
import { isDesktop } from "@/lib/desktop";
import { PermissionCenter } from "./PermissionCenter";

const PACKAGES = [
  ["devnet.apk", "Android", "Partage tout ton écran, sonne même fermée"],
  ["devnet-linux.deb", "Linux", "Paquet .deb"],
  ["devnet-windows-x64.zip", "Windows", "Archive .zip, sans installation"],
] as const;

export function PwaInstallSection() {
  const { installed, canInstall, isIos, updateReady, install, applyUpdate } = usePwa();
  const desktop = isDesktop();

  return (
    <Section icon="device" title="Application" tone={2}>
      {installed ? (
        <p className="dsec-l">DevNet est installée sur cet appareil.</p>
      ) : canInstall ? (
        <>
          <p className="dsec-l">Installée, DevNet s’ouvre en plein écran et sonne quand on t’appelle.</p>
          <button type="button" onClick={() => void install()} className="btn pri dsec-wide">Installer DevNet</button>
        </>
      ) : isIos ? (
        <div className="dsec-l">
          <p>Pour installer DevNet sur ton iPhone ou iPad :</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Ouvre cette page dans Safari.</li>
            <li>Touche le bouton Partager. Sur les iPhone récents, il est dans le menu « … ».</li>
            <li>Choisis « Sur l’écran d’accueil ».</li>
          </ol>
        </div>
      ) : (
        <p className="dsec-l">
          Dans le menu de ton navigateur, choisis « Installer DevNet » ou « Ajouter à l’écran d’accueil ».
        </p>
      )}

      {/* Les paquets de bureau n'ont de sens ni sur Android ni sur iPhone. */}
      {!isIos && (
        <div className="dsec-rows">
          {(isAndroidClient() ? PACKAGES.slice(0, 1) : desktop ? PACKAGES.slice(1) : PACKAGES).map(([file, label, hint]) => (
            <a key={file} href={`/downloads/${file}`} download={file} className="dsec-go dsec-go--get">
              <span><b>{label}</b><small>{hint}</small></span>
              <FxIcon name="download" size={18} />
            </a>
          ))}
        </div>
      )}

      <PermissionCenter />

      {updateReady && (
        <div className="dsec-sub flex flex-wrap items-center justify-between gap-3">
          <p className="text-14">Une nouvelle version est prête.</p>
          <button type="button" onClick={applyUpdate} className="btn soft">Recharger</button>
        </div>
      )}
    </Section>
  );
}
