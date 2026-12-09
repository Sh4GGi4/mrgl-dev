(() => {
  const host = document.querySelector(".net-mender");
  const root = document.documentElement;
  const day = host.querySelector(".mender-day");
  const night = host.querySelector(".mender-night");
  const variants = [
    { image: day, still: day.src, motion: new URL("net-mender-motion.webp", import.meta.url).href },
    { image: night, still: night.src, motion: new URL("net-mender-night-motion.webp", import.meta.url).href },
  ];
  const canvas = host.querySelector("canvas");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const desktop = matchMedia("(min-width: 781px)");
  const field = new Image();
  let elapsed = 0,
    last = null,
    frame = 0,
    visible = true,
    paint,
    fallback = false;

  function running() {
    return !reduced.matches && desktop.matches && visible && !document.hidden;
  }
  function draw(now) {
    if (!running()) return;
    if (last !== null) elapsed += Math.min(now - last, 100);
    last = now;
    paint(((elapsed % 6000) / 6000) * 72);
    frame = requestAnimationFrame(draw);
  }
  function update() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = null;
    if (fallback) {
      const active = root.dataset.theme === "dark" ? night : day;
      for (const { image, still, motion } of variants) {
        const url = image === active && running() ? motion : still;
        if (image.src !== url) image.src = url;
      }
      return;
    }
    const show = !!paint && !reduced.matches && desktop.matches;
    canvas.hidden = !show;
    host.classList.toggle("using-canvas", show);
    if (show && running()) frame = requestAnimationFrame(draw);
  }
  function nativeAnimation() {
    paint = null;
    fallback = true;
    canvas.hidden = true;
    host.classList.remove("using-canvas");
    update();
  }
  function prepare() {
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: "low-power",
    });
    if (!gl) {
      nativeAnimation();
      return;
    }
    const program = gl.createProgram();
    function attach(type, body) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, body);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    attach(
      gl.VERTEX_SHADER,
      "attribute vec2 point; varying vec2 uv; void main(){ uv=vec2(point.x*.5+.5,.5-point.y*.5); gl_Position=vec4(point,0.,1.); }",
    );
    attach(
      gl.FRAGMENT_SHADER,
      `
      precision highp float;
      varying vec2 uv; uniform float phase; uniform sampler2D character; uniform sampler2D poses;
      vec2 offset(float frame) {
        vec2 cell = vec2(mod(frame,12.),floor(frame/12.));
        vec2 position = (cell*41.+clamp(uv,0.,1.)*40.+.5)/vec2(492.,246.);
        return (texture2D(poses,position).rg*255.-128.)/1024.;
      }
      void main() {
        vec2 delta = mix(offset(floor(phase)),offset(mod(floor(phase)+1.,72.)),fract(phase));
        gl_FragColor = texture2D(character,uv+delta);
      }`,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const point = gl.getAttribLocation(program, "point");
    gl.enableVertexAttribArray(point);
    gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0);
    function texture(name, unit, image, premultiply) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
      for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
      for (const mode of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D, mode, gl.LINEAR);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        image,
      );
      gl.uniform1i(gl.getUniformLocation(program, name), unit);
    }
    texture("character", 0, day, true);
    texture("character", 2, night, true);
    const character = gl.getUniformLocation(program, "character");
    texture("poses", 1, field, false);
    const phase = gl.getUniformLocation(program, "phase");
    const resize = () => {
      const width = Math.max(
        1,
        Math.min(
          712,
          Math.ceil(
            host.getBoundingClientRect().width * (devicePixelRatio || 1),
          ),
        ),
      );
      if (canvas.width !== width || canvas.height !== width) {
        canvas.width = canvas.height = width;
        gl.viewport(0, 0, width, width);
      }
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    paint = (time) => {
      gl.uniform1i(character, root.dataset.theme === "dark" ? 2 : 0);
      gl.uniform1f(phase, time);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    update();
  }
  reduced.addEventListener("change", update);
  desktop.addEventListener("change", update);
  document.addEventListener("visibilitychange", update);
  canvas.addEventListener("webglcontextlost", nativeAnimation);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  observer.observe(host);
  new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  field.src = new URL("motion-field.png", import.meta.url).href;
  Promise.all([day.decode(), night.decode(), field.decode()])
    .then(prepare)
    .catch(nativeAnimation);
})();
