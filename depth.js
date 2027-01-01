/* DSAT CITY: depth in the shading itself. This adds to the lighting of every solid material, so the world has shape and distance
   also on a weak graphics chip, where the expensive picture effects are switched off. It must load before game.js. */
(function () {
  'use strict'; const T = window.THREE, C = T && T.ShaderChunk; if (!C || !C.output_fragment) return;
  C.output_fragment = `
  #if defined( STANDARD ) && ! defined( NO_DEPTH_LOOK )
  {
    vec3 dO = outgoingLight, dV = length( vViewPosition ) > 0.001 ? normalize( vViewPosition ) : vec3( 0.0, 0.0, 1.0 ), dM = dot( normal, normal ) > 0.01 ? normal : dV; // some old shapes have no surface direction
    vec3 dN = inverseTransformDirection( dM, viewMatrix );
    vec3 dP = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
    float dD = length( vViewPosition ), side = 1.0 - abs( dN.y );
    float foot = mix( 0.66, 1.0, smoothstep( - 0.1, 2.2, dP.y ) ) * mix( 0.84, 1.0, smoothstep( 0.0, 16.0, dP.y ) ); // light does not reach the foot of a wall
    float form = 1.0 - 0.42 * smoothstep( 0.15, 0.9, - dN.y ) - side * ( 0.13 * smoothstep( 0.3, 0.95, abs( dN.x ) ) ); // undersides and one pair of sides are darker
    outgoingLight = ( outgoingLight - totalEmissiveRadiance ) * mix( 1.0, foot, side ) * form + totalEmissiveRadiance;
    outgoingLight += diffuseColor.rgb * ( 0.075 + 0.05 * dN.y ) * ( 1.0 - metalnessFactor ); // a little light from all around, so the shade is not black
    float rim = pow( 1.0 - clamp( dot( dM, dV ), 0.0, 1.0 ), 3.5 ) * ( 0.4 + 0.6 * max( dN.y, 0.0 ) ) * side;
    #ifdef USE_FOG
      outgoingLight += fogColor * rim * 0.28 * ( 1.0 - smoothstep( 25.0, 90.0, dD ) ); // the edge of near things catches the sky
      outgoingLight = mix( outgoingLight, fogColor, 0.34 * ( 1.0 - exp( - max( dD - 18.0, 0.0 ) * 0.0075 ) ) ); // air between you and far things
    #endif
    if ( ! ( dot( outgoingLight, vec3( 1.0 ) ) < 5000.0 ) ) outgoingLight = dot( dO, vec3( 1.0 ) ) < 5000.0 ? dO : vec3( 0.0 ); // one bad dot would turn the whole picture black
    outgoingLight = max( outgoingLight, vec3( 0.0 ) );
  }
  #endif
` + C.output_fragment;
})();
