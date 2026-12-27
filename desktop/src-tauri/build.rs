fn main() {
    // Déclarer les commandes permet au site de les appeler : Tauri refuse
    // sinon toute commande qui vient d'une page distante.
    let commands = &[
        "desktop_info",
        "open_external",
        "notify_native",
        "set_taskbar_badge",
        "focus_window",
        "set_window_fullscreen",
        "set_window_compact",
    ];
    let attributes = tauri_build::Attributes::new()
        .app_manifest(tauri_build::AppManifest::new().commands(commands));
    tauri_build::try_build(attributes).expect("ressources de l'application");
}
