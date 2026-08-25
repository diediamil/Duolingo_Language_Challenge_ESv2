# Duolingo Language Challenge

Sorteo en directo del próximo idioma que estudiar en Duolingo, con estética de
*International Language Selection Show*: cuenta atrás, redoble de tambores,
carrusel de idiomas, revelación del ganador y confeti.

## Contenido

```text
/index.html                        Estructura del show
/styles.css                        Sistema visual completo
/script.js                         Lógica, sonido, animación y efectos
/assets/favicon.svg                Icono del sitio
/.nojekyll                         Desactiva el procesado de Jekyll
/build-standalone.py               Opcional: regenera el archivo único
/duolingo-language-challenge.html  Opcional: la misma app en un solo archivo
```

Los cuatro primeros elementos son todo lo que necesita el despliegue. Los dos
últimos son comodidades y puedes borrarlos del repositorio sin que nada deje de
funcionar.

## Despliegue en GitHub Pages

1. Sube todos los archivos a la raíz del repositorio, respetando la estructura
   anterior (incluida la carpeta `assets/` y el archivo `.nojekyll`).
2. **Settings → Pages**.
3. **Deploy from a branch**.
4. Rama `main` y carpeta `/root`.
5. Abre la URL generada.

No hay proceso de compilación, ni backend, ni base de datos: todo se ejecuta en
el navegador. Todas las rutas locales son relativas con `./`, así que la
aplicación funciona igual servida desde la raíz de un dominio, desde
`usuario.github.io/nombre-del-repositorio/` o abierta directamente desde el
disco. No hay ni una sola petición a un dominio externo, de modo que no existen
dependencias de CORS que puedan romperse al desplegar.

Un par de detalles pensados para GitHub Pages:

- **`.nojekyll`** evita que Jekyll procese el sitio. Ninguno de los archivos
  empieza por guion bajo, así que no es imprescindible, pero elimina cualquier
  sorpresa si más adelante añades carpetas.
- **Claves de almacenamiento con prefijo.** Todos los sitios de proyecto de una
  misma cuenta comparten el origen `usuario.github.io` y, por tanto, el mismo
  `localStorage`. Las claves van bajo `duolingo-language-challenge:` para no
  chocar con tus otros proyectos.
- **Nombres en minúsculas y sin espacios**, porque GitHub Pages distingue
  mayúsculas de minúsculas aunque tu ordenador no lo haga.

## Cómo ejecutarlo

Haz doble clic en `index.html` (o en `duolingo-language-challenge.html`, que no
necesita ningún archivo adjunto). No hay compilación, ni servidor, ni
dependencias externas: todo el código es HTML5, CSS3 y JavaScript vanilla.

Si prefieres servirlo por HTTP:

```bash
python3 -m http.server 8000    # y abre http://localhost:8000
```

Probado en Chrome, Edge, Firefox y Safari modernos. Es adaptable a ordenador,
tablet y móvil.

## Atajos

| Acción | Cómo |
| --- | --- |
| Lanzar el sorteo | Botón **Comenzar el sorteo** |
| Silenciar / activar el sonido | Botón de la barra superior o tecla `M` |
| Pantalla completa | Botón de la barra superior o tecla `F` |

## Los siete idiomas

Alemán · Chino mandarín · Japonés · Coreano · Ruso · Catalán · Esperanto.

Las banderas se dibujan como SVG (incluidas la Senyera y la bandera del
Esperanto): nada de emojis, así que se ven idénticas en cualquier sistema
operativo. Se generan dentro de `script.js` en lugar de cargarse como archivos
sueltos desde `assets/`, de modo que el sorteo no depende de ninguna petición de
red: si la conexión falla a mitad del show, las banderas siguen ahí. El atributo
`xmlns="http://www.w3.org/2000/svg"` que verás en el código es un identificador
de espacio de nombres, no una descarga.

## Detalles de implementación

**Aleatoriedad.** `pickRandomIndex()` usa `crypto.getRandomValues()` sobre un
`Uint32Array`. Como 2³² no es múltiplo de 7, un `% 7` directo favorecería
levemente a los primeros índices, así que se aplica muestreo por rechazo:
se descartan los valores por encima del mayor múltiplo de 7 que cabe en 32 bits.
Cada idioma sale exactamente con probabilidad 1/7 = 14,2857 %. Verificado con
700 000 tiradas (χ² = 6,89 con 6 grados de libertad; el valor crítico al 5 % es
12,59). El historial no interviene en el cálculo.

**Animación.** El ganador se decide *antes* de animar; después se construye un
recorrido que termina exactamente sobre su tarjeta. El carrusel avanza 7 vueltas
completas más el índice del ganador durante 8,6 s con una curva de
desaceleración de quinto grado y una breve rampa de arranque, todo sobre
`transform` (y un `blur` proporcional a la velocidad) para no salir de la GPU.

**Redoble de tambores.** Web Audio API pura, sin ningún MP3: un buffer de ruido
blanco en bucle pasa por un filtro de banda cuya frecuencia asciende, y se
modula con un LFO de diente de sierra invertido que acelera de 15 a 34 golpes
por segundo mientras crece el volumen. El `AudioContext` se crea en el primer
clic del usuario, respetando las políticas de autoplay.

**Confeti.** Un único `<canvas>` con `requestAnimationFrame` gestiona el polvo
ambiental y el confeti. Las partículas se emiten de forma escalonada desde dos
cañones inferiores, con gravedad, rozamiento y aleteo, y toman los colores de la
bandera ganadora. Hay un límite de partículas y se detienen solas a los pocos
segundos.

**Pantalla completa.** Fullscreen API sobre `documentElement`, con el prefijo
`webkit` como alternativa y sincronización de la etiqueta del botón mediante
`fullscreenchange`.

## Accesibilidad

Contraste alto, navegación por teclado con `:focus-visible`, `role="status"`
para el estado del sorteo y un anuncio `aria-live` con el resultado, control de
sonido siempre visible y una secuencia alternativa sin desplazamiento cuando el
sistema pide `prefers-reduced-motion: reduce`.

## Comprobaciones realizadas

- El sitio completo servido desde un subdirectorio (`/mi-repositorio/`) con
  todas las referencias resolviendo en HTTP 200 y ninguna petición a la raíz
  del dominio.
- El sorteo entero ejecutado sobre esa misma URL: 7 candidatos, secuencia de
  estados, ganador, historial y prefijo de `localStorage`.
- Ausencia de rutas absolutas, `<base>`, `url()` externos, `fetch()`, módulos
  ES y dominios de terceros en HTML, CSS y JS.

## Privacidad

No hay backend ni analítica. En `localStorage` solo se guarda la preferencia de
sonido; el historial vive en `sessionStorage` y desaparece al cerrar la pestaña.
