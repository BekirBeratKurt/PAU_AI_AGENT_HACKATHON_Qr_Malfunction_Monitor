import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import QRCodeCore from 'qrcode/lib/core/qrcode';

interface Props {
  value: string;
  size?: number;
}

export function QrMatrixSvg({ value, size = 210 }: Props) {
  const { pathData, totalModules } = useMemo(() => {
    const qr = QRCodeCore.create(value || 'kampusqr://empty', {
      errorCorrectionLevel: 'M',
    });
    const moduleCount = qr.modules.size;
    const quietZone = 2;
    let d = '';
    for (let r = 0; r < moduleCount; r += 1) {
      for (let c = 0; c < moduleCount; c += 1) {
        if (qr.modules.get(r, c)) {
          const x = c + quietZone;
          const y = r + quietZone;
          d += `M${x} ${y}h1v1h-1z`;
        }
      }
    }
    return {
      pathData: d,
      totalModules: moduleCount + quietZone * 2,
    };
  }, [value]);

  return (
    <View style={[styles.frame, { width: size + 16, height: size + 16 }]}>
      <Svg
        width={size}
        height={size}
        viewBox={`0 0 ${totalModules} ${totalModules}`}
      >
        <Rect
          x={0}
          y={0}
          width={totalModules}
          height={totalModules}
          fill="#FFFFFF"
        />
        <Path d={pathData} fill="#0F172A" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
});
