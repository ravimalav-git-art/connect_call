import { Camera, FileText, Images, MapPin, UserRound } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { colors, spacing, typography } from '../theme/theme';

export type AttachmentChoice = 'camera' | 'gallery' | 'document' | 'contact' | 'location';

const CHOICES = [
  { key: 'camera', label: 'Camera', icon: Camera, color: '#DB2777' },
  { key: 'gallery', label: 'Gallery', icon: Images, color: '#7C3AED' },
  { key: 'document', label: 'Document', icon: FileText, color: '#2563EB' },
  { key: 'contact', label: 'Contact', icon: UserRound, color: '#0284C7' },
  { key: 'location', label: 'Location', icon: MapPin, color: '#059669' },
] as const;

export const AttachmentMenu: React.FC<{ onChoose: (choice: AttachmentChoice) => void }> = ({
  onChoose,
}) => (
  <View style={styles.menu}>
    {CHOICES.map(({ key, label, icon: Icon, color }) => (
      <TouchableOpacity key={key} onPress={() => onChoose(key)} style={styles.item}>
        <View style={[styles.icon, { backgroundColor: color }]}>
          <Icon size={22} color={colors.white} />
        </View>
        <Text style={styles.label}>{label}</Text>
      </TouchableOpacity>
    ))}
  </View>
);

const styles = StyleSheet.create({
  menu: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: spacing.md,
  },
  item: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    ...typography.small,
    color: colors.textSecondary,
  },
});
