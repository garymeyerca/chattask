import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActionSheetIOS,
  Platform,
  Alert,
} from 'react-native';
import {
  GiftedChat,
  IMessage,
  Bubble,
  BubbleProps,
  InputToolbar,
} from 'react-native-gifted-chat';
import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { useRoute, RouteProp, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { messagesApi, groupsApi } from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { useChatSocket, useTypingIndicator } from '../../hooks/useSocket';
import { RootStackParamList } from '../../navigation/RootNavigator';
import { TaskCreationSheet } from '../../components/chat/TaskCreationSheet';

type ChatScreenRouteProp = RouteProp<RootStackParamList, 'Chat'>;
type ChatScreenNavProp = NativeStackNavigationProp<RootStackParamList, 'Chat'>;

interface ApiMessage {
  id: string;
  groupId: string;
  senderId: string;
  sender: {
    id: string;
    displayName: string;
    avatarUrl?: string;
  };
  content: string;
  type: string;
  createdAt: string;
  linkedTask?: {
    id: string;
    title: string;
    status: string;
    priority: string;
    assigneeId?: string;
  };
}

export function ChatScreen() {
  const route = useRoute<ChatScreenRouteProp>();
  const navigation = useNavigation<ChatScreenNavProp>();
  const { groupId, groupName } = route.params;
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  const [selectedMessage, setSelectedMessage] = useState<ApiMessage | null>(null);
  const [showTaskSheet, setShowTaskSheet] = useState(false);

  const { sendMessage, startTyping, stopTyping } = useChatSocket(groupId);
  const typingUsers = useTypingIndicator(groupId);

  // Fetch messages with pagination
  const {
    data: messagesData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
  } = useInfiniteQuery({
    queryKey: ['messages', groupId],
    queryFn: ({ pageParam }) => messagesApi.list(groupId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
  });

  // Fetch group info for members
  const { data: group } = useQuery({
    queryKey: ['groups', groupId],
    queryFn: () => groupsApi.get(groupId),
  });

  // Convert API messages to Gifted Chat format
  const messages: IMessage[] = React.useMemo(() => {
    if (!messagesData?.pages) return [];

    const allMessages = messagesData.pages.flatMap((page) => page.data);

    return allMessages.map((msg: ApiMessage) => ({
      _id: msg.id,
      text: msg.content,
      createdAt: new Date(msg.createdAt),
      user: {
        _id: msg.senderId,
        name: msg.sender.displayName,
        avatar: msg.sender.avatarUrl,
      },
      // Custom fields
      type: msg.type,
      linkedTask: msg.linkedTask,
    }));
  }, [messagesData]);

  // Handle sending messages
  const onSend = useCallback(
    (newMessages: IMessage[] = []) => {
      const message = newMessages[0];
      if (!message?.text) return;

      const tempId = `temp-${Date.now()}`;

      // Optimistic update
      queryClient.setQueryData<{ pages: any[] }>(
        ['messages', groupId],
        (old) => {
          if (!old?.pages) return old;

          const optimisticMessage: ApiMessage = {
            id: tempId,
            groupId,
            senderId: user!.id,
            sender: {
              id: user!.id,
              displayName: user!.displayName,
              avatarUrl: user?.avatarUrl,
            },
            content: message.text,
            type: 'text',
            createdAt: new Date().toISOString(),
          };

          return {
            ...old,
            pages: [
              { ...old.pages[0], data: [optimisticMessage, ...old.pages[0].data] },
              ...old.pages.slice(1),
            ],
          };
        }
      );

      // Send via socket
      sendMessage(message.text, tempId);
      stopTyping();
    },
    [groupId, user, sendMessage, stopTyping, queryClient]
  );

  // Handle long press on message
  const onLongPress = useCallback(
    (context: any, message: IMessage) => {
      // Find the original API message
      const apiMessage = messagesData?.pages
        .flatMap((p) => p.data)
        .find((m: ApiMessage) => m.id === message._id);

      if (!apiMessage) return;

      const options = ['Create Task', 'Copy', 'Cancel'];
      const cancelButtonIndex = 2;

      if (Platform.OS === 'ios') {
        ActionSheetIOS.showActionSheetWithOptions(
          {
            options,
            cancelButtonIndex,
          },
          (buttonIndex) => {
            if (buttonIndex === 0) {
              // Create Task
              setSelectedMessage(apiMessage);
              setShowTaskSheet(true);
            } else if (buttonIndex === 1) {
              // Copy - would use Clipboard API
            }
          }
        );
      } else {
        // Android - show simple alert for now
        Alert.alert(
          'Message Actions',
          '',
          [
            {
              text: 'Create Task',
              onPress: () => {
                setSelectedMessage(apiMessage);
                setShowTaskSheet(true);
              },
            },
            { text: 'Cancel', style: 'cancel' },
          ]
        );
      }
    },
    [messagesData]
  );

  // Custom bubble for task messages
  const renderBubble = (props: BubbleProps<IMessage>) => {
    const { currentMessage } = props;
    const isTaskMessage =
      (currentMessage as any)?.type === 'task_created' ||
      (currentMessage as any)?.type === 'task_completed';
    const linkedTask = (currentMessage as any)?.linkedTask;

    if (isTaskMessage && linkedTask) {
      return (
        <TouchableOpacity
          onPress={() => navigation.navigate('TaskDetail', { taskId: linkedTask.id })}
          style={styles.taskBubble}
        >
          <View style={styles.taskHeader}>
            <Text style={styles.taskIcon}>
              {linkedTask.status === 'completed' ? '✓' : '○'}
            </Text>
            <Text style={styles.taskTitle} numberOfLines={2}>
              {linkedTask.title}
            </Text>
          </View>
          <Text style={styles.taskMeta}>
            Tap to view task • {linkedTask.priority}
          </Text>
        </TouchableOpacity>
      );
    }

    return <Bubble {...props} />;
  };

  // Typing indicator
  const renderFooter = () => {
    if (typingUsers.length === 0) return null;

    const text =
      typingUsers.length === 1
        ? `${typingUsers[0]} is typing...`
        : `${typingUsers.length} people are typing...`;

    return (
      <View style={styles.typingContainer}>
        <Text style={styles.typingText}>{text}</Text>
      </View>
    );
  };

  // Handle input changes for typing indicator
  const onInputTextChanged = useCallback(
    (text: string) => {
      if (text.length > 0) {
        startTyping();
      } else {
        stopTyping();
      }
    },
    [startTyping, stopTyping]
  );

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <Text>Loading messages...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <GiftedChat
        messages={messages}
        onSend={onSend}
        user={{
          _id: user?.id || '',
          name: user?.displayName,
          avatar: user?.avatarUrl,
        }}
        renderBubble={renderBubble}
        renderFooter={renderFooter}
        onLongPress={onLongPress}
        onInputTextChanged={onInputTextChanged}
        loadEarlier={hasNextPage}
        onLoadEarlier={() => fetchNextPage()}
        isLoadingEarlier={isFetchingNextPage}
        infiniteScroll
        inverted
        alwaysShowSend
        placeholder="Message..."
        renderUsernameOnMessage
      />

      {showTaskSheet && selectedMessage && (
        <TaskCreationSheet
          visible={showTaskSheet}
          onClose={() => {
            setShowTaskSheet(false);
            setSelectedMessage(null);
          }}
          message={selectedMessage}
          groupId={groupId}
          members={group?.members || []}
        />
      )}
    </View>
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
  taskBubble: {
    backgroundColor: '#E8F4FF',
    borderRadius: 12,
    padding: 12,
    marginHorizontal: 8,
    marginVertical: 4,
    maxWidth: '80%',
    borderLeftWidth: 3,
    borderLeftColor: '#007AFF',
  },
  taskHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  taskIcon: {
    fontSize: 16,
    marginRight: 8,
    color: '#007AFF',
  },
  taskTitle: {
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
    color: '#333',
  },
  taskMeta: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
  typingContainer: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  typingText: {
    fontSize: 12,
    color: '#8E8E93',
    fontStyle: 'italic',
  },
});
