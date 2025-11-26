import { ShaderMaterial, Vector4 } from "three";

const vertexShader = `
    attribute float label;
    varying float vLabel;
    
    uniform float size;
    
    void main() {
        vLabel = label;
        vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
        gl_PointSize = size * ( 300.0 / -mvPosition.z );
        gl_Position = projectionMatrix * mvPosition;
    }
`;

const fragmentShader = `
    varying float vLabel;
    uniform vec4 labelColors[3];
    uniform float stripPosX;
    uniform float screenWidth;
    
void main() {
    // координаты внутри точки [0..1]
    vec2 coord = gl_PointCoord - vec2(0.5);
    float dist = length(coord);

    float radius = 0.5;

    // отбрасываем пиксели за пределами круга
    if (dist > radius) discard;

    vec4 color;

    int idx = int(vLabel + 0.5);  
    color = labelColors[idx];

    if (idx == 1) {
      float screenX = gl_FragCoord.x;
      float stripPixelX = stripPosX * screenWidth;
      if (screenX > stripPixelX) discard;
    }
      
    gl_FragColor = color;
}
`;

const uniforms = {
  size: { value: 0.1 },
  labelColors: {
    value: [
      new Vector4(1, 1, 1, 1), // default
      new Vector4(1, 0, 0, 1), // delete
      new Vector4(0, 1, 0, 1), // choose
    ],
  },
  stripPosX: { value: 0.5 },
  screenWidth: { value: 0 },
};

export class MyShaderMaterial {
  static shaderMaterial = new ShaderMaterial({
    uniforms: uniforms,
    vertexShader: vertexShader,
    fragmentShader: fragmentShader,
    depthTest: true,
  });

  static setScreenWidthToUniform(container: HTMLElement) {
    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.shaderMaterial.uniforms.screenWidth.value = rect.width * dpr;
  }

  static setStripPosX(value: number) {
    this.shaderMaterial.uniforms.stripPosX.value = value;
  }
}
