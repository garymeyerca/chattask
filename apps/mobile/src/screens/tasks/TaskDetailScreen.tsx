import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRoute, RouteProp, useNavigation } from '@react-navigation/native';
import { format } from 'date-fns';
import { tasksApi, groupsApi } from '../../services/api';
import { RootStackParamList } from '../../navigation/RootNavigator';
import { useAuthStore } from '../../stores/authStore';

type TaskDetailRouteProp = RouteProp<RootStackParamList, 'TaskDetail'>;

interface Task {
  id: string;
  groupId: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  dueDate?: string;
  completedAt?: string;
  creator: { id: string; displayName: string; avatarUrl?: string };
  assignee?: { id: string; displayName: string; avatarUrl?: string };
  group: { id: string; name: string };
  sourceMessage?: { id: string; content: string; createdAt: string };
  createdAt: string;
  updatedAt: string;
}

const PRIORITY_COLORS: Record<string, string> = {
  low: '#34C759',
  medium: '#FF9500',
  high: '#FF3B30',
  urgent: '#AF52DE',
};

const STATUS_OPTIONS = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];

export function TaskDetailScreen() {
  const route = useRoute<TaskDetailRouteProp>();
  const navigation = useNavigation();
  const { taskId } = route.params;
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  const { data: task, isLoading } = useQuery<Task>({
    queryKey: ['task', taskId],
    queryFn: () => tasksApi.get(taskId),
  });

  const updateMutation = useMutation({
    mutationFn: (data: { status?: string; assigneeId?: string | null }) =>
      tasksApi.update(taskId, data),
    onSuccess: (updatedTask) => {
      queryClient.setQueryData(['task', taskId], updatedTask);
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['allTasks'] });
    },
    onError: (error: any) => {
      Alert.alert(
        'Error',
        error.response?.data?.error || 'Failed to update task'
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => tasksApi.delete(taskId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] });
      queryClient.invalidateQueries({ queryKey: ['allTasks'] });
      navigation.goBack();
    },
    onError: (error: any) => {
      Alert.alert(
        'Error',
        error.response?.data?.error || 'Failed to delete task'
      );
    },
  });

  const handleStatusChange = (status: string) => {
    updateMutation.mutate({ status });
  };

  const handleAssignToMe = () => {
    updateMutation.mutate({ assigneeId: user?.id });
  };

  const handleUnassign = () => {
    updateMutation.mutate({ assigneeId: null });
  };

  const handleDelete = () => {
    Alert.alert('Delete Task', 'Are you sure you want to delete this task?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => deleteMutation.mutate(),
      },
    ]);
  };

  if (isLoading || !task) {
    return (
      <View style={styles.centered}>
        <Text>Loading...</Text>
      </View>
    );
  }

  const isCreator = task.creator.id === user?.id;
  const isAssigned = task.assignee?.id === user?.id;

  return (
    <ScrollView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View
          style={[
            styles.priorityBadge,
            { backgroundColor: PRIORITY_COLORS[task.priority] || '#999' },
          ]}
        >
          <Text style={styles.priorityText}>
            {task.priority.toUpperCase()}
          </Text>
        </View>
        <Text style={styles.groupName}>{task.group.name}</Text>
      </View>

      {/* Title */}
      <Text style={styles.title}>{task.title}</Text>

      {/* Description */}
      {task.description && (
        <Text style={styles.description}>{task.description}</Text>
      )}

      {/* Status */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Status</Text>
        <View style={styles.statusContainer}>
          {STATUS_OPTIONS.map((option) => (
            <TouchableOpacity
              key={option.value}
              style={[
                styles.statusOption,
                task.status === option.value && styles.statusOptionActive,
              ]}
              onPress={() => handleStatusChange(option.value)}
              disabled={updateMutation.isPending}
            >
              <Text
                style={[
                  styles.statusOptionText,
                  task.status === option.value && styles.statusOptionTextActive,
                ]}
              >
                {option.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Assignee */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Assignee</Text>
        {task.assignee ? (
          <View style={styles.assigneeContainer}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {task.assignee.displayName.charAt(0).toUpperCase()}
              </Text>
            </View>
            <Text style={styles.assigneeName}>{task.assignee.displayName}</Text>
            {isAssigned && (
              <TouchableOpacity onPress={handleUnassign}>
                <Text style={styles.unassignButton}>Remove</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <TouchableOpacity
            style={styles.assignButton}
            onPress={handleAssignToMe}
          >
            <Text style={styles.assignButtonText}>Assign to me</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Due Date */}
      {task.dueDate && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Due Date</Text>
          <Text
            style={[
              styles.dueDate,
              new Date(task.dueDate) < new Date() &&
                task.status !== 'completed' &&
                styles.dueDateOverdue,
            ]}
          >
            {format(new Date(task.dueDate), 'MMMM d, yyyy')}
          </Text>
        </View>
      )}

      {/* Source Message */}
      {task.sourceMessage && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Created from message</Text>
          <View style={styles.sourceMessage}>
            <Text style={styles.sourceMessageText}>
              "{task.sourceMessage.content}"
            </Text>
            <Text style={styles.sourceMessageDate}>
              {format(new Date(task.sourceMessage.createdAt), 'MMM d, h:mm a')}
            </Text>
          </View>
        </View>
      )}

      {/* Meta */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Details</Text>
        <Text style={styles.metaText}>
          Created by {task.creator.displayName}
        </Text>
        <Text style={styles.metaText}>
          {format(new Date(task.createdAt), 'MMMM d, yyyy h:mm a')}
        </Text>
        {task.completedAt && (
          <Text style={styles.metaText}>
            Completed {format(new Date(task.completedAt), 'MMMM d, yyyy h:mm a')}
          </Text>
        )}
      </View>

      {/* Delete Button (only for creator) */}
      {isCreator && (
        <TouchableOpacity
          style={styles.deleteButton}
          onPress={handleDelete}
          disabled={deleteMutation.isPending}
        >
          <Text style={styles.deleteButtonText}>
            {deleteMutation.isPending ? 'Deleting...' : 'Delete Task'}
          </Text>
        </TouchableOpacity>
      )}

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    paddingBottom: 8,
  },
  priorityBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 4,
    marginRight: 8,
  },
  priorityText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: 'bold',
  },
  groupName: {
    fontSize: 14,
    color: '#8E8E93',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  description: {
    fontSize: 16,
    color: '#666',
    paddingHorizontal: 16,
    paddingBottom: 16,
    lineHeight: 22,
  },
  section: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E5EA',
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#8E8E93',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  statusContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  statusOption: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#F2F2F7',
  },
  statusOptionActive: {
    backgroundColor: '#007AFF',
  },
  statusOptionText: {
    fontSize: 14,
    color: '#666',
  },
  statusOptionTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  assigneeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  assigneeName: {
    fontSize: 16,
    flex: 1,
  },
  unassignButton: {
    color: '#FF3B30',
    fontSize: 14,
  },
  assignButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  assignButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  dueDate: {
    fontSize: 16,
  },
  dueDateOverdue: {
    color: '#FF3B30',
  },
  sourceMessage: {
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 3,
    borderLeftColor: '#007AFF',
  },
  sourceMessageText: {
    fontSize: 14,
    fontStyle: 'italic',
    color: '#666',
  },
  sourceMessageDate: {
    fontSize: 12,
    color: '#8E8E93',
    marginTop: 8,
  },
  metaText: {
    fontSize: 14,
    color: '#8E8E93',
    marginBottom: 4,
  },
  deleteButton: {
    marginHorizontal: 16,
    marginTop: 24,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#FFE5E5',
    alignItems: 'center',
  },
  deleteButtonText: {
    color: '#FF3B30',
    fontSize: 16,
    fontWeight: '600',
  },
});
