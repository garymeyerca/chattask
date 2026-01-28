import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  ScrollView,
  Alert,
} from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { messagesApi } from '../../services/api';

interface Member {
  id: string;
  userId: string;
  user: {
    id: string;
    displayName: string;
    avatarUrl?: string;
  };
}

interface TaskCreationSheetProps {
  visible: boolean;
  onClose: () => void;
  message: {
    id: string;
    content: string;
  };
  groupId: string;
  members: Member[];
}

const PRIORITIES = [
  { value: 'low', label: 'Low', color: '#34C759' },
  { value: 'medium', label: 'Medium', color: '#FF9500' },
  { value: 'high', label: 'High', color: '#FF3B30' },
  { value: 'urgent', label: 'Urgent', color: '#AF52DE' },
];

export function TaskCreationSheet({
  visible,
  onClose,
  message,
  groupId,
  members,
}: TaskCreationSheetProps) {
  const [title, setTitle] = useState(message.content.slice(0, 200));
  const [priority, setPriority] = useState('medium');
  const [assigneeId, setAssigneeId] = useState<string | undefined>();
  const queryClient = useQueryClient();

  const createMutation = useMutation({
    mutationFn: () =>
      messagesApi.convertToTask(message.id, {
        title: title.trim(),
        priority,
        assigneeId,
      }),
    onSuccess: (task) => {
      queryClient.invalidateQueries({ queryKey: ['tasks', groupId] });
      queryClient.invalidateQueries({ queryKey: ['messages', groupId] });
      onClose();
    },
    onError: (error: any) => {
      Alert.alert(
        'Error',
        error.response?.data?.error || 'Failed to create task'
      );
    },
  });

  const handleCreate = () => {
    if (!title.trim()) {
      Alert.alert('Error', 'Please enter a task title');
      return;
    }
    createMutation.mutate();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose}>
            <Text style={styles.cancelButton}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Create Task</Text>
          <TouchableOpacity
            onPress={handleCreate}
            disabled={createMutation.isPending || !title.trim()}
          >
            <Text
              style={[
                styles.createButton,
                (createMutation.isPending || !title.trim()) &&
                  styles.createButtonDisabled,
              ]}
            >
              {createMutation.isPending ? 'Creating...' : 'Create'}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content}>
          {/* Title */}
          <View style={styles.section}>
            <Text style={styles.label}>Task Title</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="Enter task title"
              multiline
              maxLength={500}
            />
          </View>

          {/* Priority */}
          <View style={styles.section}>
            <Text style={styles.label}>Priority</Text>
            <View style={styles.priorityContainer}>
              {PRIORITIES.map((p) => (
                <TouchableOpacity
                  key={p.value}
                  style={[
                    styles.priorityButton,
                    priority === p.value && {
                      backgroundColor: p.color,
                      borderColor: p.color,
                    },
                  ]}
                  onPress={() => setPriority(p.value)}
                >
                  <Text
                    style={[
                      styles.priorityText,
                      priority === p.value && styles.priorityTextSelected,
                    ]}
                  >
                    {p.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Assignee */}
          <View style={styles.section}>
            <Text style={styles.label}>Assign to</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <TouchableOpacity
                style={[
                  styles.memberChip,
                  !assigneeId && styles.memberChipSelected,
                ]}
                onPress={() => setAssigneeId(undefined)}
              >
                <Text
                  style={[
                    styles.memberChipText,
                    !assigneeId && styles.memberChipTextSelected,
                  ]}
                >
                  Unassigned
                </Text>
              </TouchableOpacity>
              {members.map((member) => (
                <TouchableOpacity
                  key={member.userId}
                  style={[
                    styles.memberChip,
                    assigneeId === member.userId && styles.memberChipSelected,
                  ]}
                  onPress={() => setAssigneeId(member.userId)}
                >
                  <View style={styles.memberAvatar}>
                    <Text style={styles.memberAvatarText}>
                      {member.user.displayName.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.memberChipText,
                      assigneeId === member.userId &&
                        styles.memberChipTextSelected,
                    ]}
                  >
                    {member.user.displayName}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Original Message */}
          <View style={styles.section}>
            <Text style={styles.label}>Original Message</Text>
            <View style={styles.originalMessage}>
              <Text style={styles.originalMessageText}>{message.content}</Text>
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  cancelButton: {
    color: '#007AFF',
    fontSize: 16,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
  },
  createButton: {
    color: '#007AFF',
    fontSize: 16,
    fontWeight: '600',
  },
  createButtonDisabled: {
    color: '#B0D4FF',
  },
  content: {
    flex: 1,
    padding: 16,
  },
  section: {
    marginBottom: 24,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  priorityContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  priorityButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E5E5EA',
  },
  priorityText: {
    fontSize: 14,
    color: '#666',
  },
  priorityTextSelected: {
    color: '#fff',
    fontWeight: '600',
  },
  memberChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E5E5EA',
    marginRight: 8,
  },
  memberChipSelected: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  memberChipText: {
    fontSize: 14,
    color: '#666',
  },
  memberChipTextSelected: {
    color: '#fff',
  },
  memberAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E5E5EA',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  memberAvatarText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
  },
  originalMessage: {
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 3,
    borderLeftColor: '#007AFF',
  },
  originalMessageText: {
    fontSize: 14,
    color: '#666',
    fontStyle: 'italic',
  },
});
