import React, { useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { format } from 'date-fns';
import { groupsApi, tasksApi } from '../../services/api';
import { RootStackParamList } from '../../navigation/RootNavigator';
import { useAuthStore } from '../../stores/authStore';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface Task {
  id: string;
  groupId: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  dueDate?: string;
  completedAt?: string;
  creator: { id: string; displayName: string };
  assignee?: { id: string; displayName: string };
  createdAt: string;
}

interface Group {
  id: string;
  name: string;
}

const PRIORITY_COLORS: Record<string, string> = {
  low: '#34C759',
  medium: '#FF9500',
  high: '#FF3B30',
  urgent: '#AF52DE',
};

const STATUS_LABELS: Record<string, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  completed: 'Done',
};

export function TaskListScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { user } = useAuthStore();
  const [filter, setFilter] = useState<'all' | 'mine'>('mine');

  // Fetch all groups first
  const { data: groups } = useQuery<Group[]>({
    queryKey: ['groups'],
    queryFn: groupsApi.list,
  });

  // Fetch tasks for all groups
  const {
    data: allTasks,
    isLoading,
    refetch,
  } = useQuery<Task[]>({
    queryKey: ['allTasks', groups?.map((g) => g.id)],
    queryFn: async () => {
      if (!groups || groups.length === 0) return [];

      const taskPromises = groups.map((group) => tasksApi.list(group.id));
      const results = await Promise.all(taskPromises);
      return results.flat();
    },
    enabled: !!groups && groups.length > 0,
  });

  // Filter tasks based on selection
  const tasks = React.useMemo(() => {
    if (!allTasks) return [];

    let filtered = allTasks;

    if (filter === 'mine') {
      filtered = allTasks.filter((task) => task.assignee?.id === user?.id);
    }

    // Sort: open first, then by priority, then by date
    const priorityOrder = { urgent: 0, high: 1, medium: 2, low: 3 };
    const statusOrder = { open: 0, in_progress: 1, completed: 2 };

    return filtered.sort((a, b) => {
      const statusDiff = (statusOrder[a.status as keyof typeof statusOrder] || 0) -
        (statusOrder[b.status as keyof typeof statusOrder] || 0);
      if (statusDiff !== 0) return statusDiff;

      const priorityDiff = (priorityOrder[a.priority as keyof typeof priorityOrder] || 2) -
        (priorityOrder[b.priority as keyof typeof priorityOrder] || 2);
      if (priorityDiff !== 0) return priorityDiff;

      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [allTasks, filter, user?.id]);

  const getGroupName = (groupId: string) => {
    return groups?.find((g) => g.id === groupId)?.name || 'Unknown';
  };

  const renderTask = ({ item }: { item: Task }) => (
    <TouchableOpacity
      style={styles.taskItem}
      onPress={() => navigation.navigate('TaskDetail', { taskId: item.id })}
    >
      <View style={styles.taskHeader}>
        <View
          style={[
            styles.statusIndicator,
            item.status === 'completed' && styles.statusCompleted,
          ]}
        >
          {item.status === 'completed' && (
            <Text style={styles.checkmark}>✓</Text>
          )}
        </View>
        <View style={styles.taskInfo}>
          <Text
            style={[
              styles.taskTitle,
              item.status === 'completed' && styles.taskTitleCompleted,
            ]}
            numberOfLines={2}
          >
            {item.title}
          </Text>
          <View style={styles.taskMeta}>
            <View
              style={[
                styles.priorityBadge,
                { backgroundColor: PRIORITY_COLORS[item.priority] || '#999' },
              ]}
            >
              <Text style={styles.priorityText}>
                {item.priority.charAt(0).toUpperCase()}
              </Text>
            </View>
            <Text style={styles.groupName}>{getGroupName(item.groupId)}</Text>
            {item.assignee && (
              <Text style={styles.assignee}>• {item.assignee.displayName}</Text>
            )}
          </View>
        </View>
      </View>
      {item.dueDate && (
        <Text
          style={[
            styles.dueDate,
            new Date(item.dueDate) < new Date() &&
              item.status !== 'completed' &&
              styles.dueDateOverdue,
          ]}
        >
          Due {format(new Date(item.dueDate), 'MMM d')}
        </Text>
      )}
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      {/* Filter tabs */}
      <View style={styles.filterContainer}>
        <TouchableOpacity
          style={[
            styles.filterTab,
            filter === 'mine' && styles.filterTabActive,
          ]}
          onPress={() => setFilter('mine')}
        >
          <Text
            style={[
              styles.filterTabText,
              filter === 'mine' && styles.filterTabTextActive,
            ]}
          >
            My Tasks
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.filterTab,
            filter === 'all' && styles.filterTabActive,
          ]}
          onPress={() => setFilter('all')}
        >
          <Text
            style={[
              styles.filterTabText,
              filter === 'all' && styles.filterTabTextActive,
            ]}
          >
            All Tasks
          </Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={tasks}
        keyExtractor={(item) => item.id}
        renderItem={renderTask}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={refetch} />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {filter === 'mine'
                ? 'No tasks assigned to you'
                : 'No tasks in any group'}
            </Text>
          </View>
        }
        contentContainerStyle={tasks.length === 0 ? { flex: 1 } : undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  filterContainer: {
    flexDirection: 'row',
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  filterTab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 8,
    backgroundColor: '#F2F2F7',
  },
  filterTabActive: {
    backgroundColor: '#007AFF',
  },
  filterTabText: {
    fontSize: 14,
    color: '#666',
  },
  filterTabTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  taskItem: {
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  taskHeader: {
    flexDirection: 'row',
  },
  statusIndicator: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#007AFF',
    marginRight: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusCompleted: {
    backgroundColor: '#34C759',
    borderColor: '#34C759',
  },
  checkmark: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  taskInfo: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 4,
  },
  taskTitleCompleted: {
    textDecorationLine: 'line-through',
    color: '#8E8E93',
  },
  taskMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  priorityBadge: {
    width: 20,
    height: 20,
    borderRadius: 4,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  priorityText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: 'bold',
  },
  groupName: {
    fontSize: 13,
    color: '#8E8E93',
  },
  assignee: {
    fontSize: 13,
    color: '#8E8E93',
    marginLeft: 4,
  },
  dueDate: {
    fontSize: 12,
    color: '#8E8E93',
    marginTop: 8,
    marginLeft: 36,
  },
  dueDateOverdue: {
    color: '#FF3B30',
  },
  empty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyText: {
    fontSize: 16,
    color: '#8E8E93',
  },
});
