# TURN — relais des appels

Les appels audio/vidéo restent en pair-à-pair quand le réseau le permet.
Derrière un NAT symétrique, un pare-feu d'entreprise ou certains opérateurs
mobiles, le pair-à-pair échoue : seul un serveur TURN relaie alors les
médias. La signalisation, elle, passe déjà par l'application.

## Configuration

Ajoutez ces valeurs à `.env.local`, puis redéployez :

```dotenv
NEXT_PUBLIC_CALL_STUN=stun:stun.l.google.com:19302
NEXT_PUBLIC_CALL_TURN_URL=turn:turn.exemple.tld:3478?transport=udp
NEXT_PUBLIC_CALL_TURN_USER=devnet
NEXT_PUBLIC_CALL_TURN_PASSWORD=<mot de passe long>
```

`NEXT_PUBLIC_CALL_FORCE_RELAY=true` force le média par le TURN. C'est un
mode de diagnostic : il permet de vérifier le relais et de reproduire un
réseau restrictif, pas un réglage de production.

## Coturn autohébergé

Exemple de démarrage (adapter l'IP publique et les ports) :

```bash
docker run -d --name devnet-turn --network host coturn/coturn \
  -n --log-file=stdout --lt-cred-mech \
  --user=devnet:'<mot de passe long>' --realm=turn.exemple.tld \
  --listening-port=3478 --fingerprint \
  --min-port=49160 --max-port=49200 \
  --relay-ip=<IP publique>
```

Ouvrez `3478/udp` et la plage `49160-49200/udp` dans le pare-feu. Pour les
réseaux qui bloquent l'UDP, ajoutez un écouteur TLS `5349/tcp` et
`NEXT_PUBLIC_CALL_TURN_URL=turns:turn.exemple.tld:5349?transport=tcp`.

Un TURN public doit être supervisé : les allocations expirent après dix
minutes, et une saturation de la plage de relais coupe les appels en cours.

## Vérifier

1. Ouvrir un appel à deux, avec `NEXT_PUBLIC_CALL_FORCE_RELAY=true`.
2. Dans `chrome://webrtc-internals`, vérifier que la paire sélectionnée a des
   candidats `relay` des deux côtés.
3. Dans les journaux coturn, `ALLOCATE` puis `CHANNEL_BIND` doivent réussir.
4. Refaire l'essai depuis deux réseaux distincts (par exemple Wi-Fi et
   partage de connexion mobile) : c'est le seul essai qui valide réellement
   le relais de bout en bout.

## Sécurité

Les variables `NEXT_PUBLIC_*` sont visibles du navigateur. Des identifiants
TURN statiques conviennent au staging ; en production, préférez un TURN
managé avec identifiants éphémères, ou coturn en `--use-auth-secret` derrière
une route qui signe des identifiants à durée courte. Ne mettez jamais le
secret partagé TURN dans une variable `NEXT_PUBLIC_*`.
