import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/hooks/use-theme';
import { fontSize, fontFamily, spacing } from '@/constants/theme';
import { useScreenScroll } from '@/components/ui/screen';

export type TextInputRef = React.ComponentRef<typeof TextInput>;

export type TextFieldProps = {
  label: string;
  helper?: string;
  error?: string;
  secureTextEntry?: boolean;
  leadingIcon?: keyof typeof Ionicons.glyphMap;
  inputRef?: React.Ref<TextInputRef>;
} & Omit<TextInputProps, 'value' | 'onChangeText' | 'secureTextEntry'> & {
  value: string;
  onChangeText: (text: string) => void;
};

/**
 * 2026 Modern Text Input:
 * - Floating feel with clear label above
 * - Soft surfaceAlt fill, radius 14, 52px tall
 * - Optional leading Ionicon tinted on focus/error
 * - 1.5px consistent accent border + focus background lift (no dynamic elevation for lag-free Android IME)
 * - Auto-notifies parent Screen on focus so the field scrolls cleanly above the keyboard
 * - Clean vertical centering with zero-padding to eliminate Android line-height shifts
 * - Facebook-style clean vector eye toggle
 */
export function TextField({
  label,
  helper,
  error,
  value,
  onChangeText,
  secureTextEntry = false,
  leadingIcon,
  inputRef,
  onFocus,
  onBlur,
  ...rest
}: TextFieldProps) {
  const { t, i18n } = useTranslation();
  const isRtl = i18n.language === 'ar';
  const theme = useTheme();
  const screenScroll = useScreenScroll();
  const fieldRef = useRef<React.ComponentRef<typeof View>>(null);
  const [focused, setFocused] = useState(false);
  const [isSecure, setIsSecure] = useState(secureTextEntry);

  const hasError = !!error;
  const borderColor = hasError
    ? theme.error
    : focused
      ? theme.primary
      : theme.border;

  const iconColor = hasError
    ? theme.error
    : focused
      ? theme.primary
      : theme.textSecondary;

  const toggleLabel = isSecure ? t('auth.showPassword') : t('auth.hidePassword');
  const rtlTextStyle = {
    textAlign: (isRtl ? 'right' : 'left') as 'right' | 'left',
    writingDirection: (isRtl ? 'rtl' : 'ltr') as 'rtl' | 'ltr',
  };

  const dirStyle = { direction: (isRtl ? 'rtl' : 'ltr') as 'rtl' | 'ltr' };

  return (
    <View ref={fieldRef} collapsable={false} style={[styles.field, dirStyle]}>
      <Text style={[styles.label, rtlTextStyle, { color: theme.textPrimary }]}>{label}</Text>
      <View
        style={[
          styles.inputContainer,
          dirStyle,
          {
            borderRadius: theme.radius.input,
            backgroundColor: focused ? theme.surface : theme.surfaceAlt,
            borderColor,
          },
        ]}
      >
        {leadingIcon ? (
          <View pointerEvents="none" style={styles.leadingIcon}>
            <Ionicons name={leadingIcon} size={20} color={iconColor} />
          </View>
        ) : null}
        <TextInput
          {...rest}
          ref={inputRef}
          accessibilityRole="text"
          autoCorrect={false}
          onBlur={(e) => {
            setFocused(false);
            screenScroll?.onInputBlur(fieldRef.current);
            onBlur?.(e);
          }}
          onChangeText={onChangeText}
          onFocus={(e) => {
            setFocused(true);
            screenScroll?.onInputFocus(fieldRef.current);
            onFocus?.(e);
          }}
          secureTextEntry={isSecure}
          placeholderTextColor={theme.textSecondary}
          style={[
            styles.input,
            rtlTextStyle,
            {
              color: theme.textPrimary,
            },
          ]}
          value={value}
        />
        {secureTextEntry && (
          <EyeToggle
            onPress={() => setIsSecure((current) => !current)}
            accessibilityLabel={toggleLabel}
            isSecure={isSecure}
          />
        )}
      </View>
      {hasError ? (
        <Text style={[styles.errorText, rtlTextStyle, { color: theme.error }]}>{error}</Text>
      ) : helper ? (
        <Text style={[styles.helperText, rtlTextStyle, { color: theme.textSecondary }]}>
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

function EyeToggle({
  onPress,
  accessibilityLabel,
  isSecure,
}: {
  onPress: () => void;
  accessibilityLabel: string;
  isSecure: boolean;
}) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.eyeToggle,
        { opacity: pressed ? 0.6 : 1 },
      ]}
    >
      <Ionicons
        name={isSecure ? 'eye-off-outline' : 'eye-outline'}
        size={22}
        color={theme.textSecondary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: {
    marginBottom: spacing.md,
    width: '100%',
  },
  label: {
    fontFamily: fontFamily.semiBold,
    fontSize: fontSize.label,
    fontWeight: '600',
    marginBottom: spacing.xs,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    paddingHorizontal: spacing.md,
    gap: 10,
    borderWidth: 1.5,
  },
  leadingIcon: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    fontFamily: fontFamily.regular,
    height: '100%',
    fontSize: fontSize.body,
    paddingVertical: 0,
    textAlignVertical: 'center',
  },
  eyeToggle: {
    width: 30,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  helperText: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.caption,
    marginTop: spacing.xs,
  },
  errorText: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.caption,
    marginTop: spacing.xs,
  },
});
