//! DevNet sur le bureau.
//!
//! La fenêtre charge le **site déployé**, comme le fait la coquille
//! Android. Il n'y a donc pas de seconde base de code, et pas de version
//! qui prend du retard : quand le site change, l'application change.
//!
//! Ce que Rust apporte ici, et que le web ne sait pas faire seul :
//!
//! - **notifications natives** : libnotify sur Linux, toasts Action Center
//!   sur Windows ;
//! - **badge de la barre des tâches / dock**, qui vit au-delà de l'onglet ;
//! - **une seule instance** : un second lancement ramène la fenêtre
//!   existante au premier plan au lieu d'en ouvrir une deuxième ;
//! - **liens externes** confiés au navigateur du système ;
//! - **liens interceptés** : la fenêtre ne sort jamais du site.

use serde::Serialize;
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    webview::WebviewWindowBuilder,
    Manager, WebviewUrl, WebviewWindow, WindowEvent,
};

/// L'adresse que la fenêtre affiche. `DEVNET_URL` permet de compiler une
/// version qui pointe ailleurs (recette, localhost) sans toucher au code.
fn site_url() -> url::Url {
    let raw = std::env::var("DEVNET_URL")
        .unwrap_or_else(|_| "https://devnet-brown.vercel.app".to_string());
    url::Url::parse(&raw).unwrap_or_else(|_| {
        url::Url::parse("https://devnet-brown.vercel.app").expect("URL par defaut")
    })
}

/// Ce que la fenêtre peut afficher. Tout le reste part au navigateur :
/// une coquille qui navigue où on veut redevient un navigateur.
fn is_internal(url: &url::Url, site: &url::Url) -> bool {
    url.scheme() == site.scheme() && url.host_str() == site.host_str()
}

#[derive(Serialize, Clone)]
struct DesktopInfo {
    app: &'static str,
    desktop: bool,
    platform: &'static str,
    version: String,
}

fn platform_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "linux"
    }
}

pub fn run() {
    let site = site_url();
    let site_for_setup = site.clone();

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_shell::init())
        .manage(site_for_setup)
        .setup(|app| {
            let site = app.state::<url::Url>().inner().clone();

            // Une seule origine : tout ce qui n'est pas le site part au
            // navigateur du système. Une coquille qui navigue où on veut
            // redevient un navigateur, et perd le retour à DevNet.
            // `create: false` dans la configuration : la fenêtre est bâtie
            // ici, pas par Tauri avant le hook. C'est le seul endroit où
            // l'on peut tenir le `main` et lui poser son garde de
            // navigation.
            let guard_site = site.clone();
            let app_handle = app.handle().clone();
            let window_handle = app_handle.clone();
            tauri::async_runtime::spawn(async move {
                let built = WebviewWindowBuilder::new(
                    &window_handle,
                    "main",
                    WebviewUrl::External(guard_site.clone()),
                )
                // Le garde ne trie plus par origine.
                //
                // Il le faisait, et il cassait la lecture : la politique de
                // navigation voit aussi les **cadres** — le lecteur YouTube
                // d'une publication, un aperçu, un widget — et chacun de ces
                // cadres partait dans le navigateur. Cliquer sur une vidéo
                // ouvrait donc un onglet, et la vidéo ne se lisait jamais.
                //
                // Ce qui reste ici est la seule chose qu'une coquille doit
                // interdire : les protocoles qui ne sont pas du web. Sortir
                // vers un site est décidé par la page, qui appelle
                // `open_external` (components/DesktopLinks) : elle seule sait
                // si un lien est une sortie voulue ou une lecture.
                .on_navigation(|url| {
                    matches!(url.scheme(), "http" | "https" | "about" | "data" | "blob")
                })
                .title("DevNet")
                .inner_size(1280.0, 860.0)
                .min_inner_size(380.0, 560.0)
                .center()
                .visible(false)
                // La couleur de la charte papier : la fenêtre n'est jamais
                // un rectangle blanc, même avant le premier octet du site.
                .background_color(tauri::webview::Color(0xEF, 0xEA, 0xE0, 0xFF))
                .initialization_script(format!(
                    "window.__DEVNET_DESKTOP__ = {{ platform: '{}', version: '{}' }};",
                    platform_name(),
                    env!("CARGO_PKG_VERSION")
                ))
                // Le premier chargement montre la fenêtre : avant, c'était
                // un rectangle uni le temps que le réseau réponde.
                .on_page_load(|window, _payload| {
                    if !window.is_visible().unwrap_or(false) {
                        let _ = window.show();
                    }
                })
                .build();
                if let Err(error) = built {
                    eprintln!("[fenetre] {error}");
                }
            });

            // Pas de barre de menus : « Affichage », « Aide » et leurs
            // semblables sont des mots de fenêtre de navigateur, posés
            // au-dessus de l'interface qu'on a dessinée. Les raccourcis
            // qu'ils portaient vivent maintenant dans la page
            // (components/DesktopShortcuts), et les actions dans /reglages.
            install_tray(&app_handle);
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { .. } = event {
                window.app_handle().exit(0);
            }
        })
        .invoke_handler(tauri::generate_handler![
            desktop_info,
            open_external,
            notify_native,
            set_taskbar_badge,
            focus_window,
            set_window_fullscreen
        ])
        .run(tauri::generate_context!())
        .expect("DevNet n'a pas pu demarrer");
}
/// Un élément de menu, quelle que soit la plateforme : c'est le
/// raccourci qui décide du rendu (barre native, menu déroulant).
fn menu_item(
    app: &tauri::AppHandle,
    id: &str,
    label: &str,
    accelerator: &str,
) -> MenuItem<tauri::Wry> {
    let shortcut: Option<&str> = if accelerator.is_empty() {
        None
    } else {
        Some(accelerator)
    };
    match MenuItem::with_id(app, id, label, true, shortcut) {
        Ok(item) => item,
        Err(error) => {
            eprintln!("[menu] {id} : {error}");
            let none: Option<&str> = None;
            MenuItem::new(app, label, false, none).expect("element de menu")
        }
    }
}


fn open_in_browser(target: &str) {
    let _ = opener_program().and_then(|command| {
        std::process::Command::new(command)
            .arg(target)
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
            .map(|_| ())
            .ok()
    });
}

fn opener_program() -> Option<&'static str> {
    if cfg!(target_os = "windows") {
        Some("explorer")
    } else if cfg!(target_os = "macos") {
        Some("open")
    } else {
        Some("xdg-open")
    }
}

/// Une icone de zone de notification : le chemin le plus court vers
/// DevNet quand la fenetre est fermee.
fn install_tray(app: &tauri::AppHandle) {
    // Sans icone de la barre, un bureau qui ne fournit pas d'AppIndicator
    // ferait planter le demarrage. L'icone est un confort, pas DevNet.
    let open = menu_item(app, "tray_open", "Ouvrir DevNet", "");
    let quit = menu_item(app, "tray_quit", "Quitter", "");
    let separator = match PredefinedMenuItem::separator(app) {
        Ok(item) => item,
        Err(error) => {
            eprintln!("[tray] {error}");
            return;
        }
    };
    let menu = match Menu::with_items(app, &[&open, &separator, &quit]) {
        Ok(menu) => menu,
        Err(error) => {
            eprintln!("[tray] menu : {error}");
            return;
        }
    };

    let built = TrayIconBuilder::with_id("devnet-tray")
        .tooltip("DevNet")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "tray_open" => {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.unminimize();
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
            "tray_quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                if let Some(window) = tray.app_handle().get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
        })
        .build(app);

    if let Err(error) = built {
        eprintln!("[tray] icone indisponible : {error}");
    }
}

#[tauri::command]
fn desktop_info() -> DesktopInfo {
    DesktopInfo {
        app: "devnet-desktop",
        desktop: true,
        platform: platform_name(),
        version: env!("CARGO_PKG_VERSION").to_string(),
    }
}

/// Ouvre une adresse dans le navigateur du systeme. Seules les adresses
/// web passent : une page ne doit pas pouvoir lancer un executable local.
#[tauri::command]
fn open_external(url: String) -> Result<(), String> {
    let parsed = url::Url::parse(&url).map_err(|error| error.to_string())?;
    if parsed.scheme() != "https" && parsed.scheme() != "http" {
        return Err("adresse refusee".to_string());
    }
    // Une adresse de DevNet n'a rien a faire dans le navigateur : c'est la
    // fenetre qui la porte, et l'ouvrir dehors ferait deux applications.
    if is_internal(&parsed, &site_url()) {
        return Err("adresse interne".to_string());
    }
    open_in_browser(parsed.as_str());
    Ok(())
}

/// Affiche une notification par le gestionnaire du systeme.
#[tauri::command]
fn notify_native(app: tauri::AppHandle, title: String, body: String) -> Result<(), String> {
    use tauri_plugin_notification::NotificationExt;
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|error| error.to_string())
}

/// Ramene la fenetre au premier plan.
///
/// La connexion Google/GitHub se termine dans le navigateur : sans ce
/// geste, la personne revient sur un onglet web et ne voit pas que la
/// session est deja arrivee dans l'application.
#[tauri::command]
fn focus_window(window: WebviewWindow) -> Result<(), String> {
    window.unminimize().map_err(|error| error.to_string())?;
    window.set_focus().map_err(|error| error.to_string())
}

/// Le plein ecran de la **fenetre**, pas d'un element de page.
///
/// WebKitGTK ne met pas un `div` en plein ecran comme Chrome le fait :
/// `requestFullscreen` y echoue sans bruit, et le bouton du lecteur
/// semblait mort. Ici, c'est la fenetre entiere qui passe en plein
/// ecran — ce que la personne demande de toute facon quand elle clique
/// ce bouton depuis l'application.
#[tauri::command]
fn set_window_fullscreen(window: WebviewWindow, fullscreen: bool) -> Result<(), String> {
    window
        .set_fullscreen(fullscreen)
        .map_err(|error| error.to_string())
}

/// Pose le badge de la barre des taches (Windows) ou du dock (Linux).
#[tauri::command]
fn set_taskbar_badge(window: WebviewWindow, count: u32) -> Result<(), String> {
    let value = if count == 0 { None } else { Some(count as i64) };
    window
        .set_badge_count(value)
        .map_err(|error| error.to_string())
}
