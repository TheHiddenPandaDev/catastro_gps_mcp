# Publicar el MCP y los SDKs — checklist para Dani

## Versión 2.6.0 (29-dic-2026): riesgos por dirección, lotes y entrada con OAuth

Herramientas nuevas `get_risks_at_address`, `start_batch` y `get_batch`; anotaciones en todas; entrada con OAuth o con la clave
en una cabecera (la de la URL se sigue aceptando). `search_address`, sin Suiza, Liechtenstein ni Dinamarca. La API ya tiene
las dos funciones en producción. Los pasos de abajo valen igual, con `catastro-gps-mcp@2.6.0`, y los SDKs van en 2.8.0.

### Entrada con OAuth: qué hay que hacer una vez

El servidor remoto deja entrar con OAuth si tiene `OAUTH_SECRET` (32 bytes o más). Sin él, todo sigue como en 2.5.1.

```bash
flyctl secrets set OAUTH_SECRET="$(openssl rand -base64 48)" --stage -a parcelgps-mcp
flyctl deploy --remote-only
curl -s https://mcp.parcelgps.com/.well-known/oauth-authorization-server
```

- `--stage` guarda el secreto sin reiniciar; entra con el despliegue. No hace falta apuntarlo: si se pierde, se pone otro.
  Cambiarlo cierra todas las sesiones, y cada cliente vuelve a pegar su clave.
- **Una sola máquina.** Los códigos usados y las sesiones revocadas se recuerdan en memoria. Con dos máquinas, o después de
  un despliegue, una sesión cerrada con `/revoke` podría volver a servir hasta que caduque. Revocar la clave corta siempre.
- El registro oficial (`server.json`) dice que la cabecera ya no es obligatoria: se publica después de activar OAuth.

### Directorio de conectores de Claude: qué falta

Se envía en https://claude.ai/directory/manage → Submit new → MCP connector, con un plan de pago de Claude.

| Requisito | Estado |
|-----------|--------|
| HTTPS, OAuth 2.0, título y permisos en cada herramienta, nombres de 64 caracteres o menos | Hecho en 2.6.0; falta desplegar |
| Probado como conector propio en Claude, con todas las herramientas | Falta: después de desplegar, con una clave del plan Growth |
| Documentación pública | https://www.parcelgps.com/en/cadastre-mcp-server |
| Política de privacidad | https://www.parcelgps.com/en/privacy. Falta nombrar el conector y poner al día los proveedores de alojamiento |
| Icono, nombre (100), frase (200), descripción (2.000), de 1 a 5 categorías, contacto de soporte | Falta escribirlo en el formulario |
| Tres ejemplos de uso que funcionen | En el README; elegir tres y probarlos |
| Paso de autenticación | «Required when the server asks»: las herramientas se listan sin entrar |
| Cuenta de prueba | Solo si la piden, por correo. Nunca una clave en el formulario |
| Siete aceptaciones de la política | Las marca Dani |

Tras el envío pasa un análisis automático, sale como «Community» y hay que pulsar **Publish**. Normas:
https://claude.com/docs/connectors/building/submission y
https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy.

## Versión 2.5.1 (28-dic-2026): sin Suiza ni Liechtenstein, y los permisos de obra de Francia

Herramienta nueva `get_building_permits` y siete herramientas que pasan al plan Growth. Sustituye a la 2.4.0, que nunca llegó
a npm ni al registro: los pasos de abajo valen igual, con `catastro-gps-mcp@2.5.1`.

## Versión 2.4.0 (28-dic-2026): historial de cultivos

Herramienta nueva `get_crop_history`; relieve y movimiento del suelo solo con la referencia; Luxemburgo en `search_area`.
Sustituye a la 2.3.1, que nunca llegó a npm ni al registro: los pasos de abajo valen igual, con `catastro-gps-mcp@2.4.0`.

## Versión 2.3.1: doce herramientas nuevas y Suecia por bloques agrícolas

Edificios, planeamiento, certificado energético, tiempo de un día, red eléctrica, EUDR, valor oficial del suelo, ventas
cercanas, empresas de una parcela francesa y tres búsquedas (parcelas por filtros, recintos por cultivo, parcelas dentro
de un área). Incluye lo de 2.2.3, que no llegó a npm ni al registro.

**Primero la API** (publicada el 25-dic, v1684 a v1689). Orden: API en producción y comprobada → `catastrogps@2.6.1` (npm y PyPI) y tag `go/v2.6.1` → `parcelgps@2.6.1` →
`catastro-gps-mcp@2.3.1` en npm → `mcp-publisher login dns …`, `mcp-publisher validate` y `mcp-publisher publish` →
`flyctl deploy --remote-only` del servidor remoto.

Al publicar:

- **Estado el 25-dic-2026:** la API y el servidor remoto están publicados y PyPI también; faltan npm (los tres paquetes) y el
  registro oficial, que piden la sesión de Dani, y el tag de Go.
- El tiempo de espera por defecto pasa de 20 a 30 segundos. Quien lo tenga escrito en su configuración no nota nada.
- Glama relee GitHub, pero la ficha y el conector «Parcel GPS» se rellenaron a mano con la cifra vieja de países: hay que
  dejarlos en «25 European countries, and partial in Sweden and Scotland».

## Versión 2.2.3 (18-nov-2026): Suecia completa, cifra pública 28

Suecia pasa a catastro completo (Lantmäteriet). Textos: «28 European countries», parcial solo Escocia. Remoto desplegado
en Fly. Falta (Dani): `npm publish --access public --auth-type=web` y después `mcp-publisher login dns …` +
`mcp-publisher publish`.

## Versión 2.2.2 (16-nov-2026): una sola versión

El registro iba en 2.2.1 (apuntando a npm 2.2.0) y el servidor decía 2.2.0 en `tools/list`. 2.2.2 iguala npm, registro
y servidor remoto. **Publicada el 16-nov** en npm, en el registro oficial y en el remoto de Fly. La próxima versión
tiene que ser 2.2.3 o superior. El npm de 2.2.2 lleva un `build/sse.js` viejo e inofensivo; desde 5d13484 el build
borra `build/` antes de compilar. npm pidió confirmación en el navegador (`--auth-type=web`), no código.

## Servidor online (26-oct-2026): directorios

- **Registro oficial**: `server.json` lleva `remotes` (`https://mcp.parcelgps.com/mcp`). Como npm sigue en 2.2.0, se publica
  una entrada `2.2.1` con el paquete npm `2.2.0` + el remoto: `server.json` con `"version": "2.2.1"` y
  `mcp-publisher login dns …` + `mcp-publisher publish` (§3a). Lo lanza Dani: el clasificador me bloquea `publish`.
  **Publicada el 26-oct**: el registro va en 2.2.1, así que la próxima versión del MCP (npm + registro) tiene que ser
  2.2.2 o superior.
  PulseMCP (altas en pausa desde 3-sep) y los conectores de Glama lo recogen del registro.
- **Glama**: ficha `TheHiddenPandaDev/catastro_gps_mcp` corregida (cobertura y URL online) y conector «Parcel GPS» enviado a
  revisión en glama.ai/mcp/connectors. Sin clave el servidor responde `initialize` y `tools/list`, que es lo que mira su
  comprobación de salud.
- **Smithery**: no acepta altas ni cambios desde oct-2026 («Updating servers has been removed»); su pasarela cierra el
  31-oct. La ficha local `thehiddenpanda/catastro-gps` se queda como está.
- **mcp.so**: solo alta de pago (39 $). Dani, 26-oct: no se paga.

## Versión 2.2.0 (23-oct-2026): recintos SIGPAC

Preparada, sin publicar (espera el OK de Dani). Orden: `catastrogps@2.2.0` → `parcelgps@2.2.0` →
`catastro-gps-mcp@2.2.0` (npm, con `--otp`) → `mcp-publisher publish`. PyPI `catastrogps==2.2.0` / `parcelgps==2.2.0`
y el tag Go `go/v2.2.0` desde `main` de `catastro_gps_sdks` una vez fusionado su PR.

## Versión 2.1.0 (21-oct-2026): subparcelas, colindantes, callejero y catálogo de cultivos

npm nunca recibió 2.0.0 (se quedó en 1.3.2): 2.1.0 es la primera del MCP sobre `/v1`. Orden: `catastrogps@2.1.0` →
`parcelgps@2.1.0` → `catastro-gps-mcp@2.1.0` → `mcp-publisher publish`. PyPI 2.1.0 y Go `go/v2.1.0` los publica Claude
(no piden OTP). npm pide OTP en cada `publish`: `npm publish --access public --otp=123456`.

## Versión 2.0.0 (20-oct-2026): API v1 en inglés

El MCP 2.0.0 y los SDKs 2.0.0 hablan con `https://api.parcelgps.com/v1/...` (campos en inglés). Orden obligatorio:
`catastrogps@2.0.0` (npm) y `catastrogps==2.0.0` (PyPI) ANTES que los alias `parcelgps@2.0.0` / `parcelgps==2.0.0`,
porque estos dependen de `catastrogps ^2.0.0`. Tras publicar `catastrogps@2.0.0` en npm, correr
`npm install --package-lock-only` en `sdks/parcelgps/javascript` (su lockfile aún apunta a 1.0.0). Go: tag `go/v2.0.0`
(el módulo pasa a `.../go/v2`). No publicar el MCP antes de que `/v1` esté desplegado en producción.

## Versión 1.3.2 (6-oct-2026): qué hay que volver a enviar

| Directorio | Qué hacer | Manual |
|------------|-----------|--------|
| npm | `npm login --auth-type=web` y `npm publish` en este repo | Sí (Dani) |
| Registro oficial MCP | `mcp-publisher login dns ...` (o github) y `mcp-publisher publish` DESPUÉS de npm | Sí (Dani) |
| Smithery | Rehacer el bundle `catastro-gps-mcp-2.1.0.mcpb` y `smithery mcp publish` (§5) | Sí (Dani) |
| Glama | Relee GitHub solo; si la ficha no muestra las 20 tools en unos días, "Sync" en la ficha reclamada | No |
| PulseMCP | Se alimenta del registro oficial | No |
| mcp.so | Lee GitHub; si la ficha sigue con 11 tools, editarla desde la cuenta | No (revisar) |

Todo está preparado y verificado en local (tests, build, `npm pack --dry-run`, `python -m build`,
`twine check`, `mcp-publisher validate`, `mcpb pack`). Lo único que falta son **tus cuentas**.
Sigue el orden: cada paso depende del anterior.

| # | Canal | Qué publica | Necesita | Tiempo |
|---|-------|-------------|----------|--------|
| 0 | Decidir namespace | nada | leer §0 | 2 min |
| 1 | npm | `catastro-gps-mcp@2.1.0` y `catastrogps@2.1.0` y `parcelgps@2.1.0` | cuenta npm con 2FA | 5 min |
| 2 | PyPI | `catastrogps==2.1.0` y `parcelgps==2.1.0` | cuenta PyPI con 2FA + token | 10 min |
| 3 | Registro oficial MCP | `com.parcelgps/catastro-gps` | DNS de parcelgps.com (o GitHub) | 15 min |
| 4 | Glama | ficha reclamada | GitHub | 5 min |
| 5 | Smithery | bundle MCPB | cuenta Smithery | 10 min |
| 6 | PulseMCP | nada (se alimenta del registro) | — | 0 |
| 7 | mcp.so | ficha | cuenta GitHub | 5 min |

---

## 0. Namespace del registro oficial: dominio o GitHub

El nombre del servidor en el registro va grabado en `package.json` (`mcpName`) y en
`server.json` (`name`), y **tienen que coincidir**. Está puesto
`com.parcelgps/catastro-gps` (verificación por DNS). La alternativa es
`io.github.TheHiddenPandaDev/catastro-gps` (verificación por GitHub).

| | Dominio `es.catastrogps/…` | GitHub `io.github.TheHiddenPandaDev/…` |
|---|---|---|
| Lo que ve el cliente | La marca, igual que Predio (`com.prediohq/catastro`) | El nombre de la organización de GitHub, que no es la marca |
| Qué hay que hacer | Un registro TXT en la raíz de `parcelgps.com` + una clave privada guardada | `mcp-publisher login github` y ya |
| Requisito | Acceso al DNS de parcelgps.com (cdmon); OpenSSL 3 (`brew install openssl@3`) | Ser **Owner** de la org TheHiddenPandaDev (lo eres: rol `admin`) |
| Riesgo | Si se pierde la clave, se genera otra y se cambia el TXT | Ninguno; se puede migrar al dominio más adelante (nombre nuevo) |
| CI futuro | La clave privada va como secreto | Token de GitHub con `read:org` |

**Recomendación: dominio.** La ficha es lo primero que se compara con Predio y el nombre de
marca da confianza. Si hoy no puedes tocar el DNS, cambia las dos cadenas a
`io.github.TheHiddenPandaDev/catastro-gps` (en `package.json` → `mcpName`, en `server.json` →
`name`, y el comentario `mcp-name` del README), `npm test` (un test comprueba que coinciden) y
sigue con GitHub. Hazlo **antes** del paso 1: el `mcpName` viaja dentro del paquete de npm.

---

## 1. npm

Requisitos: cuenta en npmjs.com con 2FA activado ("Authorization and publishing"). Eres dueño
de `catastro-gps-mcp` (1.0.2 ya publicado). El nombre `catastrogps` está libre (comprobado el
29-sep-2026).

```bash
npm login
npm whoami

cd ~/thp-repos/catastro_gps_mcp
git pull
npm ci
npm publish --access public
npm view catastro-gps-mcp version

cd ~/thp-repos/catastro_gps_sdks/javascript
git pull
npm ci
npm publish --access public
npm view catastrogps version
```

`prepublishOnly` ejecuta typecheck, tests y build: si algo falla, no se publica. npm pedirá el
código 2FA en cada `publish`.

---

## 2. PyPI

Requisitos: cuenta en pypi.org con 2FA y un **API token** (Account settings → API tokens →
"Entire account" la primera vez; tras publicar, sustitúyelo por uno limitado al proyecto
`catastrogps`). El nombre está libre (comprobado el 29-sep-2026).

```bash
cd ~/thp-repos/catastro_gps_sdks/python
python3 -m venv .venv && source .venv/bin/activate
pip install -U build twine pytest httpx
pytest -q
rm -rf dist && python -m build
twine check dist/*
twine upload dist/*
```

Usuario `__token__`, contraseña el token `pypi-…`. Comprueba en https://pypi.org/project/catastrogps/.

Opcional antes: probarlo en TestPyPI con `twine upload -r testpypi dist/*` (cuenta aparte).

---

## 3. Registro oficial MCP (registry.modelcontextprotocol.io)

Requisito: el paso 1 hecho (el registro comprueba que `catastro-gps-mcp@2.1.0` existe en npm
y que su `package.json` lleva el mismo `mcpName`).

Instalar `mcp-publisher`:

```bash
brew install mcp-publisher
mcp-publisher --help
```

### 3a. Con dominio (recomendado)

```bash
brew install openssl@3
OPENSSL=/opt/homebrew/opt/openssl@3/bin/openssl
mkdir -p ~/.mcp-registry && cd ~/.mcp-registry
$OPENSSL genpkey -algorithm Ed25519 -out parcelgps-com.pem
PUBLIC_KEY="$($OPENSSL pkey -in parcelgps-com.pem -pubout -outform DER | tail -c 32 | base64)"
echo "parcelgps.com. IN TXT \"v=MCPv1; k=ed25519; p=${PUBLIC_KEY}\""
```

1. Crea ese TXT **en la raíz** de `parcelgps.com`. El DNS está en **cdmon**
   (`ns1.cdmon.net`, comprobado el 29-sep-2026): panel de cdmon → Dominios → parcelgps.com →
   Gestión DNS → Añadir registro, *Nombre* vacío o `@` (raíz), *Tipo* TXT, *Valor* lo que va
   entre comillas (`v=MCPv1; k=ed25519; p=…`). No en `_mcp.parcelgps.com`: tiene que ser la
   raíz. Si ya hay otros TXT (SPF, verificaciones), no se tocan: se añade uno más.
2. Espera a que se vea: `dig +short TXT parcelgps.com` debe listar el `v=MCPv1`.
3. Guarda `parcelgps-com.pem` en tu gestor de contraseñas. No va a ningún repo.

```bash
cd ~/thp-repos/catastro_gps_mcp
PRIVATE_KEY="$($OPENSSL pkey -in ~/.mcp-registry/parcelgps-com.pem -noout -text | grep -A3 "priv:" | tail -n +2 | tr -d ' :\n')"
mcp-publisher login dns --domain parcelgps.com --private-key "${PRIVATE_KEY}"
mcp-publisher validate
mcp-publisher publish
curl -s "https://registry.modelcontextprotocol.io/v0.1/servers?search=com.parcelgps"
```

### 3b. Con GitHub (si no hay DNS)

Primero cambia el namespace (§0) y publica en npm con ese `mcpName`. Después:

```bash
cd ~/thp-repos/catastro_gps_mcp
mcp-publisher login github
mcp-publisher publish
```

En cada versión nueva: sube `version` en `package.json`, `server.json` (dos sitios),
`manifest.json`, `smithery.yaml` y `src/version.ts` (el test `release metadata` falla si no
coinciden), `npm publish` y `mcp-publisher publish`.

---

## 4. Glama (glama.ai/mcp/servers)

Glama indexa GitHub solo. El repo lleva `glama.json` con `DanielRomanMartinez` como maintainer,
que es lo que exige Glama para reclamar un servidor de una organización.

1. Busca "catastro" en https://glama.ai/mcp/servers. Si no sale, "Add server" con la URL
   `https://github.com/TheHiddenPandaDev/catastro_gps_mcp`.
2. En la ficha, "Login with GitHub to claim".
3. Una vez reclamada: revisa nombre, descripción y categoría (Location / Real estate). Glama da
   una nota de calidad que sube si puede arrancar el servidor e inspeccionar las tools; para eso
   pide configurar en su panel el comando (`npx -y catastro-gps-mcp`) y la variable
   `CATASTROGPS_API_KEY`. Usa una clave **del plan gratis**, dedicada a Glama, para poder
   revocarla.

---

## 5. Smithery (smithery.ai)

Smithery ya no construye servidores stdio desde `smithery.yaml`: publica una URL remota o un
**bundle MCPB**. No hay servidor remoto desplegado, así que va por bundle. El `smithery.yaml`
del repo se queda para Glama y otros índices que aún lo leen.

```bash
cd ~/thp-repos/catastro_gps_mcp
npm ci && npm run build
npm prune --omit=dev
npx -y @anthropic-ai/mcpb pack . catastro-gps-mcp-2.1.0.mcpb
npm ci

npx -y @smithery/cli login
npx -y @smithery/cli mcp publish ./catastro-gps-mcp-2.1.0.mcpb -n thehiddenpanda/catastro-gps
```

El mismo `.mcpb` sirve para instalar con doble clic en Claude Desktop: súbelo también como
asset de un release de GitHub (`gh release create v2.1.0 catastro-gps-mcp-2.1.0.mcpb`).

Si la CLI de Smithery pide otro formato de nombre o de login, manda su ayuda
(`npx @smithery/cli mcp publish --help`), no este documento.

---

## 6. PulseMCP (pulsemcp.com)

No acepta envíos: lee el registro oficial y GitHub. Tras el paso 3 aparece solo en unos días.
Si en una semana no está, usa su formulario de sugerencias con la URL del repo.

---

## 7. mcp.so

1. https://mcp.so/submit → "Login with GitHub".
2. URL: `https://github.com/TheHiddenPandaDev/catastro_gps_mcp` (tiene que ser un repo
   público: lo es).
3. Completa el borrador: nombre "Catastro GPS", descripción del README, categoría
   "Location Services". Al guardar se publica tras revisión (gratis; hay una opción de pago
   para saltarse la cola que no hace falta).

---

## Después de publicar

- Comprueba que `npx -y catastro-gps-mcp` arranca con una clave real y que `search_address`
  devuelve una referencia para "Calle Mallorca 213, Barcelona".
- Anota fechas y URLs de cada ficha en Jira (CAT) y en `thp-docs/productos/catastro-gps.md`.
- El repo de SDKs (`TheHiddenPandaDev/catastro_gps_sdks`) es **privado**: los paquetes no lo
  enlazan. Si quieres que npm/PyPI muestren "Repository", hazlo público y añade la URL.
