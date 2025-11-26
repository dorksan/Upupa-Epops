import { ShaderMaterial, Vector4 } from "three";

const vertexShader = `
    uniform float size;
    
    void main() {
        vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
        gl_PointSize = size * ( 300.0 / -mvPosition.z );
        gl_Position = projectionMatrix * mvPosition;
    }
`;

const fragmentShader = `
    uniform vec4 myColor;

    void main() {
        // координаты внутри точки [0..1]
        vec2 coord = gl_PointCoord - vec2(0.5);
        float dist = length(coord);

        float radius = 0.5;

        // отбрасываем пиксели за пределами круга
        if (dist > radius) discard;

        vec4 color;
        
        gl_FragColor = myColor;
    }
`;

const uniforms = {
  size: { value: 0.1 },
  myColor: {
    value: new Vector4(0, 1, 0, 1),
  },
};

export class MySubShaderMaterial {
  static shaderMaterial = new ShaderMaterial({
    uniforms: uniforms,
    vertexShader: vertexShader,
    fragmentShader: fragmentShader,
    depthTest: true,
  });
}
