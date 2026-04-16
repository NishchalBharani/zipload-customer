import { useState, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, Animated, Easing,
  ActivityIndicator, ScrollView, Alert,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase, handleSupabaseError, withRetry } from '../../lib/supabase';
import { Colors, FontFamily, FontSize, Spacing, Radius } from '../../constants/theme';

// Validation schemas
const validateEmail = (email: string) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

const validatePassword = (password: string) => {
  return password.length >= 8; // Increased from 6 for security
};

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<Date | null>(null);
  const scaleAnim = useRef(new Animated.Value(1)).current;

  // Rate limiting
  const isLocked = lockedUntil && lockedUntil > new Date();
  const isValid = validateEmail(email) && validatePassword(password) && !isLocked;

  // Clear lock after timeout
  useEffect(() => {
    if (lockedUntil) {
      const timer = setTimeout(() => {
        setLockedUntil(null);
        setAttempts(0);
      }, lockedUntil.getTime() - Date.now());
      return () => clearTimeout(timer);
    }
  }, [lockedUntil]);

  const animatePress = () => {
    Animated.sequence([
      Animated.timing(scaleAnim, { 
        toValue: 0.96, 
        duration: 80, 
        useNativeDriver: true, 
        easing: Easing.out(Easing.quad) 
      }),
      Animated.timing(scaleAnim, { 
        toValue: 1, 
        duration: 120, 
        useNativeDriver: true, 
        easing: Easing.out(Easing.back(2)) 
      }),
    ]).start();
  };

  const handleAuth = async () => {
    if (!isValid) return;
    
    // Rate limiting
    if (attempts >= 5) {
      const lockTime = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
      setLockedUntil(lockTime);
      setError('Too many attempts. Please try again in 15 minutes.');
      return;
    }

    animatePress();
    setLoading(true);
    setError('');

    try {
      if (isSignUp) {
        const { data, error: signUpError } = await withRetry(() => 
          supabase.auth.signUp({ 
            email, 
            password,
            options: {
              emailRedirectTo: 'yourapp://verify-email',
              data: {
                full_name: email.split('@')[0], // Temporary name
                role: 'customer'
              }
            }
          })
        );

        if (signUpError) throw signUpError;

        if (data.user) {
          // Show email verification message
          Alert.alert(
            'Verify Your Email',
            'We\'ve sent a verification link to your email. Please verify before signing in.',
            [{ text: 'OK' }]
          );
          setIsSignUp(false); // Switch to sign in tab
          setEmail('');
          setPassword('');
        }
      } else {
        const { data, error: signInError } = await withRetry(() =>
          supabase.auth.signInWithPassword({ email, password })
        );

        if (signInError) throw signInError;

        // Check if email is verified
        if (data.user && !data.user.email_confirmed_at) {
          await supabase.auth.signOut();
          Alert.alert(
            'Email Not Verified',
            'Please verify your email before signing in. Check your inbox for the verification link.',
            [
              { text: 'Resend Email', onPress: resendVerificationEmail },
              { text: 'OK' }
            ]
          );
          return;
        }

        // Reset attempts on successful login
        setAttempts(0);
        router.replace('/(app)/home');
      }
    } catch (err: any) {
      console.error('Auth error:', err);
      
      // Increment attempts on failure
      setAttempts(prev => prev + 1);
      
      // Handle specific errors
      if (err.message?.includes('Email not confirmed')) {
        Alert.alert(
          'Email Not Verified',
          'Please verify your email before signing in.',
          [
            { text: 'Resend Email', onPress: resendVerificationEmail },
            { text: 'OK' }
          ]
        );
      } else {
        setError(handleSupabaseError(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const resendVerificationEmail = async () => {
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email,
      });
      if (error) throw error;
      Alert.alert('Success', 'Verification email sent!');
    } catch (err: any) {
      Alert.alert('Error', handleSupabaseError(err));
    }
  };

  const handleForgotPassword = async () => {
    if (!validateEmail(email)) {
      Alert.alert('Error', 'Please enter a valid email first');
      return;
    }

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: 'yourapp://reset-password',
      });
      if (error) throw error;
      Alert.alert(
        'Password Reset',
        'Check your email for password reset instructions.'
      );
    } catch (err: any) {
      Alert.alert('Error', handleSupabaseError(err));
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Hero Section */}
          <View style={styles.heroSection}>
            <View style={styles.logoContainer}>
              <Text style={styles.logoEmoji}>⚡</Text>
            </View>
            <Text style={styles.appName}>ZipLoad</Text>
            <Text style={styles.tagline}>Move anything. Instantly.</Text>
          </View>

          {/* Tab toggle */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tab, !isSignUp && styles.tabActive]}
              onPress={() => { 
                setIsSignUp(false); 
                setError(''); 
                setAttempts(0);
              }}
            >
              <Text style={[styles.tabText, !isSignUp && styles.tabTextActive]}>
                Sign In
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, isSignUp && styles.tabActive]}
              onPress={() => { 
                setIsSignUp(true); 
                setError(''); 
                setAttempts(0);
              }}
            >
              <Text style={[styles.tabText, isSignUp && styles.tabTextActive]}>
                Create Account
              </Text>
            </TouchableOpacity>
          </View>

          {/* Form */}
          <View style={styles.formSection}>
            <Text style={styles.heading}>
              {isSignUp ? 'Create your\naccount' : 'Welcome\nback'}
            </Text>

            {/* Email */}
            <View style={styles.inputWrapper}>
              <Text style={styles.label}>Email</Text>
              <View style={[
                styles.inputContainer,
                email && !validateEmail(email) && styles.inputError
              ]}>
                <Text style={styles.inputIcon}>✉️</Text>
                <TextInput
                  style={styles.input}
                  value={email}
                  onChangeText={(t) => { 
                    setEmail(t.toLowerCase().trim()); 
                    setError(''); 
                  }}
                  placeholder="you@example.com"
                  placeholderTextColor={Colors.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                  editable={!isLocked}
                />
              </View>
              {email && !validateEmail(email) && (
                <Text style={styles.fieldError}>Invalid email format</Text>
              )}
            </View>

            {/* Password */}
            <View style={styles.inputWrapper}>
              <Text style={styles.label}>Password</Text>
              <View style={[
                styles.inputContainer,
                password && !validatePassword(password) && styles.inputError
              ]}>
                <Text style={styles.inputIcon}>🔒</Text>
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={(t) => { 
                    setPassword(t); 
                    setError(''); 
                  }}
                  placeholder={isSignUp ? "Minimum 8 characters" : "Enter password"}
                  placeholderTextColor={Colors.textMuted}
                  secureTextEntry
                  returnKeyType="done"
                  onSubmitEditing={handleAuth}
                  editable={!isLocked}
                />
              </View>
              {isSignUp && password && !validatePassword(password) && (
                <Text style={styles.fieldError}>
                  Password must be at least 8 characters
                </Text>
              )}
            </View>

            {/* Forgot Password - Only for sign in */}
            {!isSignUp && (
              <TouchableOpacity 
                onPress={handleForgotPassword}
                style={styles.forgotContainer}
              >
                <Text style={styles.forgotText}>Forgot Password?</Text>
              </TouchableOpacity>
            )}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            {isLocked && (
              <Text style={styles.lockedText}>
                🔒 Too many attempts. Try again later.
              </Text>
            )}

            <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
              <TouchableOpacity
                style={[
                  styles.button, 
                  (!isValid || loading) && styles.buttonDisabled
                ]}
                onPress={handleAuth}
                disabled={!isValid || loading}
                activeOpacity={0.9}
              >
                {loading ? (
                  <ActivityIndicator color={Colors.bg} size="small" />
                ) : (
                  <Text style={styles.buttonText}>
                    {isSignUp ? 'Create Account →' : 'Sign In →'}
                  </Text>
                )}
              </TouchableOpacity>
            </Animated.View>

            <Text style={styles.terms}>
              By continuing, you agree to our{' '}
              <Text style={styles.termsLink}>Terms of Service</Text>
              {' '}and{' '}
              <Text style={styles.termsLink}>Privacy Policy</Text>
            </Text>
          </View>

          <View style={styles.bottomDecoration}>
            <Text style={styles.deliveryText}>🏍️ · 🛺 · 🚛</Text>
            <Text style={styles.bottomText}>Bikes · Tempos · Trucks</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: Colors.bg 
  },
  scroll: { 
    flexGrow: 1, 
    paddingHorizontal: Spacing['2xl'] 
  },
  heroSection: { 
    alignItems: 'center', 
    paddingTop: Spacing['4xl'], 
    paddingBottom: Spacing['2xl'] 
  },
  logoContainer: {
    width: 72, 
    height: 72, 
    borderRadius: Radius.xl,
    backgroundColor: Colors.primary, 
    alignItems: 'center', 
    justifyContent: 'center',
    marginBottom: Spacing.md,
    shadowColor: Colors.primary, 
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5, 
    shadowRadius: 24, 
    elevation: 12,
  },
  logoEmoji: { 
    fontSize: 36 
  },
  appName: { 
    fontFamily: FontFamily.displayBold, 
    fontSize: FontSize['3xl'], 
    color: Colors.textPrimary, 
    letterSpacing: -0.5 
  },
  tagline: { 
    fontFamily: FontFamily.regular, 
    fontSize: FontSize.sm, 
    color: Colors.textSecondary, 
    marginTop: Spacing.xs, 
    letterSpacing: 0.5 
  },
  tabRow: {
    flexDirection: 'row', 
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.lg, 
    padding: 4, 
    marginBottom: Spacing['2xl'],
    borderWidth: 1, 
    borderColor: Colors.border,
  },
  tab: { 
    flex: 1, 
    paddingVertical: Spacing.sm, 
    alignItems: 'center', 
    borderRadius: Radius.md 
  },
  tabActive: { 
    backgroundColor: Colors.primary 
  },
  tabText: { 
    fontFamily: FontFamily.semiBold, 
    fontSize: FontSize.sm, 
    color: Colors.textMuted 
  },
  tabTextActive: { 
    color: Colors.bg 
  },
  formSection: { 
    flex: 1 
  },
  heading: { 
    fontFamily: FontFamily.displayBold, 
    fontSize: FontSize['2xl'], 
    color: Colors.textPrimary, 
    lineHeight: 38, 
    letterSpacing: -0.5, 
    marginBottom: Spacing['2xl'] 
  },
  inputWrapper: { 
    marginBottom: Spacing.base 
  },
  label: { 
    fontFamily: FontFamily.medium, 
    fontSize: FontSize.sm, 
    color: Colors.textSecondary, 
    marginBottom: Spacing.xs 
  },
  inputContainer: {
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.lg, 
    borderWidth: 1.5, 
    borderColor: Colors.border,
    height: 56, 
    paddingHorizontal: Spacing.base, 
    gap: Spacing.sm,
  },
  inputError: {
    borderColor: Colors.error,
    borderWidth: 2,
  },
  inputIcon: { 
    fontSize: 18 
  },
  input: { 
    flex: 1, 
    fontFamily: FontFamily.medium, 
    fontSize: FontSize.base, 
    color: Colors.textPrimary 
  },
  fieldError: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.error,
    marginTop: Spacing.xs,
  },
  forgotContainer: {
    alignSelf: 'flex-end',
    marginBottom: Spacing.md,
  },
  forgotText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    color: Colors.primary,
  },
  errorText: { 
    fontFamily: FontFamily.regular, 
    fontSize: FontSize.sm, 
    color: Colors.error, 
    marginBottom: Spacing.md, 
    textAlign: 'center' 
  },
  lockedText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.error,
    textAlign: 'center',
    marginBottom: Spacing.md,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    padding: Spacing.sm,
    borderRadius: Radius.md,
  },
  button: {
    backgroundColor: Colors.primary, 
    borderRadius: Radius.lg, 
    height: 58,
    alignItems: 'center', 
    justifyContent: 'center', 
    marginTop: Spacing.base,
    shadowColor: Colors.primary, 
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, 
    shadowRadius: 16, 
    elevation: 8,
  },
  buttonDisabled: { 
    backgroundColor: Colors.bgElevated, 
    shadowOpacity: 0, 
    elevation: 0 
  },
  buttonText: { 
    fontFamily: FontFamily.displayBold, 
    fontSize: FontSize.md, 
    color: Colors.bg 
  },
  terms: { 
    fontFamily: FontFamily.regular, 
    fontSize: FontSize.xs, 
    color: Colors.textMuted, 
    textAlign: 'center', 
    marginTop: Spacing.lg, 
    lineHeight: 18 
  },
  termsLink: { 
    color: Colors.primary 
  },
  bottomDecoration: { 
    alignItems: 'center', 
    paddingBottom: Spacing['2xl'], 
    paddingTop: Spacing['2xl'] 
  },
  deliveryText: { 
    fontSize: 28, 
    letterSpacing: 8 
  },
  bottomText: { 
    fontFamily: FontFamily.regular, 
    fontSize: FontSize.xs, 
    color: Colors.textMuted, 
    marginTop: Spacing.sm, 
    letterSpacing: 2, 
    textTransform: 'uppercase' 
  },
});