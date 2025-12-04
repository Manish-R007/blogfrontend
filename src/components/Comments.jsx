import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import appwriteService from '../appwrite/config';
import Button from './Button';

function Comments({ blogId }) {
  const [allComments, setAllComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [commentCount, setCommentCount] = useState(0);
  const [error, setError] = useState('');
  const [userProfiles, setUserProfiles] = useState({}); // Store user profiles by userId
  const [profilePictures, setProfilePictures] = useState({}); // Store profile picture URLs

  const userData = useSelector((state) => state.auth.userData);
  const navigate = useNavigate();

  // Fetch ALL comments (including replies)
  const fetchAllComments = async () => {
    try {
      setLoading(true);
      setError('');
      
      // Get ALL comments (top-level + replies)
      const commentsData = await appwriteService.getComments(blogId);
      console.log("📝 All comments fetched:", commentsData.documents);
      
      setAllComments(commentsData.documents || []);
      
      // Get comment count
      const count = await appwriteService.getCommentCount(blogId);
      setCommentCount(count);
      
      // Extract unique user IDs from comments
      const userIds = [...new Set(commentsData.documents.map(comment => comment.userId))];
      await loadUserProfiles(userIds);
      
    } catch (error) {
      console.error('Error fetching comments:', error);
      setError('Failed to load comments. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Load user profiles and profile pictures
  const loadUserProfiles = async (userIds) => {
    try {
      if (userIds.length === 0) return;
      
      console.log("👥 Loading profiles for users:", userIds);
      
      // Load profile pictures from localStorage
      const newProfilePictures = {};
      const profilesToLoad = {};
      
      userIds.forEach(userId => {
        // Try to get profile picture from localStorage
        const profilePicId = localStorage.getItem(`profilePic_${userId}`);
        
        if (profilePicId) {
          // Generate URL for profile picture
          const profilePicUrl = getProfilePictureUrl(profilePicId);
          if (profilePicUrl) {
            newProfilePictures[userId] = profilePicUrl;
          }
        }
        
        // Store user info for initials/fallback
        profilesToLoad[userId] = { userId };
      });
      
      // Update profile pictures state
      setProfilePictures(prev => ({ ...prev, ...newProfilePictures }));
      
      // Try to get user names from comments or other sources
      const commentsWithUserInfo = allComments.reduce((acc, comment) => {
        if (comment.userId && !acc[comment.userId]) {
          acc[comment.userId] = {
            userId: comment.userId,
            name: comment.userName || 'User',
            email: comment.userEmail || ''
          };
        }
        return acc;
      }, {});
      
      setUserProfiles(prev => ({ ...prev, ...commentsWithUserInfo, ...profilesToLoad }));
      
    } catch (error) {
      console.error('Error loading user profiles:', error);
    }
  };

  // Function to generate profile picture URL
  const getProfilePictureUrl = (fileId) => {
    if (!fileId) return null;
    
    try {
      // Try file view first
      let url = appwriteService.getFileView(fileId);
      if (url) return url;
      
      // Fallback to download
      url = appwriteService.getFileDownload(fileId);
      if (url) return url;
      
      // Last resort: preview
      url = appwriteService.getFilePreview(fileId, 100, 100, 90);
      return url;
      
    } catch (error) {
      console.error('Error generating profile picture URL:', error);
      return null;
    }
  };

  // Organize comments into a tree structure
  const organizeComments = (comments) => {
    const commentMap = {};
    const rootComments = [];
    
    // First pass: create a map of all comments
    comments.forEach(comment => {
      commentMap[comment.$id] = {
        ...comment,
        replies: []
      };
    });
    
    // Second pass: organize into tree
    comments.forEach(comment => {
      if (comment.parentId && commentMap[comment.parentId]) {
        // This is a reply, add it to parent's replies
        commentMap[comment.parentId].replies.push(commentMap[comment.$id]);
      } else if (!comment.parentId) {
        // This is a top-level comment
        rootComments.push(commentMap[comment.$id]);
      }
    });
    
    return rootComments;
  };

  // Get user initials for avatar fallback
  const getUserInitials = (userId) => {
    const user = userProfiles[userId];
    if (!user || !user.name) return 'U';
    
    return user.name
      .split(' ')
      .map(word => word.charAt(0))
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  // Get avatar color based on user ID
  const getAvatarColor = (userId) => {
    if (!userId) return '#6B7280';
    const colors = [
      '#EF4444', '#F59E0B', '#10B981', '#3B82F6', 
      '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16'
    ];
    const index = userId.charCodeAt(0) % colors.length;
    return colors[index];
  };

  // Handle profile picture click - navigate to user profile
  const handleProfileClick = (userId, e) => {
    e.preventDefault();
    e.stopPropagation();
    if (userId) {
      navigate(`/profile/${userId}`);
    }
  };

  // Submit new comment
  const submitComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) {
      alert('Please write a comment');
      return;
    }
    if (!userData) {
      alert('Please login to comment');
      return;
    }

    try {
      await appwriteService.createComment({
        blogId,
        content: newComment,
        userId: userData.$id,
        userName: userData.name || userData.email?.split('@')[0] || 'Anonymous',
        userEmail: userData.email || '',
        parentId: null
      });
      
      setNewComment('');
      fetchAllComments(); // Refresh comments
      alert('Comment posted successfully!');
    } catch (error) {
      console.error('Error submitting comment:', error);
      alert('Failed to post comment. Please try again.');
    }
  };

  // Initial fetch
  useEffect(() => {
    fetchAllComments();
  }, [blogId]);

  // Format date
  const formatDate = (dateString) => {
    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffMs = now - date;
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMs / 3600000);
      const diffDays = Math.floor(diffMs / 86400000);

      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays < 7) return `${diffDays}d ago`;
      
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
      });
    } catch (e) {
      return 'Recently';
    }
  };

  // Comment component (handles replies recursively)
  const Comment = ({ comment, level = 0 }) => {
    const [isReplying, setIsReplying] = useState(false);
    const [replyContent, setReplyContent] = useState('');
    const [isEditing, setIsEditing] = useState(false);
    const [editContent, setEditContent] = useState(comment.content);
    const [showReplies, setShowReplies] = useState(false);
    
    const isAuthor = userData && comment.userId === userData.$id;
    const profilePicture = profilePictures[comment.userId];
    const userProfile = userProfiles[comment.userId];
    const userName = userProfile?.name || comment.userName || 'User';
    const userInitials = getUserInitials(comment.userId);
    const avatarColor = getAvatarColor(comment.userId);

    // Submit reply
    const submitReply = async (e) => {
      e.preventDefault();
      if (!replyContent.trim()) {
        alert('Please write a reply');
        return;
      }
      if (!userData) {
        alert('Please login to reply');
        return;
      }

      try {
        await appwriteService.createComment({
          blogId,
          content: replyContent,
          userId: userData.$id,
          userName: userData.name || userData.email?.split('@')[0] || 'Anonymous',
          userEmail: userData.email || '',
          parentId: comment.$id
        });
        
        setReplyContent('');
        setIsReplying(false);
        fetchAllComments(); // Refresh all comments
        alert('Reply posted successfully!');
      } catch (error) {
        console.error('Error submitting reply:', error);
        alert('Failed to post reply. Please try again.');
      }
    };

    // Update comment
    const updateComment = async (e) => {
      e.preventDefault();
      if (!editContent.trim()) {
        alert('Please write a comment');
        return;
      }

      try {
        await appwriteService.updateComment(comment.$id, editContent);
        setIsEditing(false);
        fetchAllComments(); // Refresh comments
        alert('Comment updated successfully!');
      } catch (error) {
        console.error('Error updating comment:', error);
        alert('Failed to update comment. Please try again.');
      }
    };

    // Delete comment
    const deleteComment = async () => {
      if (!window.confirm('Are you sure you want to delete this comment?')) return;

      try {
        await appwriteService.deleteComment(comment.$id);
        fetchAllComments(); // Refresh comments
        alert('Comment deleted successfully!');
      } catch (error) {
        console.error('Error deleting comment:', error);
        alert('Failed to delete comment. Please try again.');
      }
    };

    return (
      <div className={`mt-4 ${level > 0 ? 'ml-8 border-l-2 border-blue-500/20 pl-4' : ''}`}>
        <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700/50 hover:border-blue-500/30 transition-colors duration-300">
          {/* Comment header with profile picture */}
          <div className="flex justify-between items-start mb-3">
            <div className="flex items-center gap-3">
              {/* Profile Picture / Avatar - Clickable */}
              <Link 
                to={`/profile/${comment.userId}`}
                onClick={(e) => handleProfileClick(comment.userId, e)}
                className="relative group cursor-pointer"
              >
                {profilePicture ? (
                  <div className="relative">
                    <img
                      src={profilePicture}
                      alt={userName}
                      className="w-10 h-10 rounded-full object-cover border-2 border-gray-600 shadow-lg group-hover:border-blue-500 transition-all duration-300"
                      onError={(e) => {
                        console.error("❌ Profile image failed to load");
                        e.target.style.display = 'none';
                        // Fallback will show automatically
                      }}
                      crossOrigin="anonymous"
                    />
                    {/* Fallback initials (hidden unless image fails) */}
                    <div 
                      className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold shadow-lg border-2 border-gray-600 absolute top-0 left-0 group-hover:border-blue-500 transition-all duration-300"
                      style={{ 
                        backgroundColor: avatarColor,
                        display: 'none' // Hidden by default
                      }}
                      ref={el => {
                        if (el) {
                          // Check if image failed to load, then show initials
                          const img = el.previousSibling;
                          if (img && img.style.display === 'none') {
                            el.style.display = 'flex';
                          }
                        }
                      }}
                    >
                      {userInitials}
                    </div>
                  </div>
                ) : (
                  <div 
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold shadow-lg border-2 border-gray-600 group-hover:border-blue-500 transition-all duration-300"
                    style={{ backgroundColor: avatarColor }}
                  >
                    {userInitials}
                  </div>
                )}
                
                {/* Hover tooltip */}
                <div className="absolute left-1/2 transform -translate-x-1/2 bottom-full mb-2 hidden group-hover:block z-10">
                  <div className="bg-gray-900 text-white text-xs rounded py-1 px-2 whitespace-nowrap">
                    View {userName}'s profile
                  </div>
                  <div className="absolute left-1/2 transform -translate-x-1/2 top-full w-0 h-0 border-l-4 border-r-4 border-t-4 border-l-transparent border-r-transparent border-t-gray-900"></div>
                </div>
              </Link>
              
              <div>
                {/* User Name - Clickable */}
                <Link 
                  to={`/profile/${comment.userId}`}
                  onClick={(e) => handleProfileClick(comment.userId, e)}
                  className="font-bold text-blue-300 hover:text-blue-200 transition-colors cursor-pointer"
                >
                  {userName}
                </Link>
                <div className="flex items-center gap-2 text-sm text-gray-400">
                  <span>{formatDate(comment.$createdAt)}</span>
                  {comment.isEdited && (
                    <span className="px-2 py-0.5 bg-gray-700/50 rounded text-xs">edited</span>
                  )}
                </div>
              </div>
            </div>
            
            {/* Actions */}
            {isAuthor && !isEditing && !isReplying && (
              <div className="flex gap-3">
                <button
                  onClick={() => setIsEditing(true)}
                  className="text-blue-400 hover:text-blue-300 text-sm font-medium hover:underline"
                >
                  Edit
                </button>
                <button
                  onClick={deleteComment}
                  className="text-red-400 hover:text-red-300 text-sm font-medium hover:underline"
                >
                  Delete
                </button>
              </div>
            )}
          </div>

          {/* Comment content */}
          {isEditing ? (
            <form onSubmit={updateComment} className="mt-3">
              <textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                className="w-full bg-gray-900/70 border border-blue-500/50 rounded-lg p-4 text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all"
                rows="3"
                placeholder="Edit your comment..."
              />
              <div className="flex gap-3 mt-3">
                <Button
                  type="submit"
                  bgColor="bg-blue-600 hover:bg-blue-700"
                  className="px-5 py-2.5 rounded-lg"
                >
                  Update Comment
                </Button>
                <Button
                  type="button"
                  bgColor="bg-gray-700 hover:bg-gray-600"
                  className="px-5 py-2.5 rounded-lg"
                  onClick={() => {
                    setIsEditing(false);
                    setEditContent(comment.content);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <p className="text-gray-200 whitespace-pre-wrap leading-relaxed text-[1.05rem]">
              {comment.content}
            </p>
          )}

          {/* Reply button and replies toggle */}
          {!isEditing && !isReplying && (
            <div className="flex justify-between items-center mt-4 pt-3 border-t border-gray-700/50">
              <button
                onClick={() => setIsReplying(true)}
                className="text-blue-400 hover:text-blue-300 text-sm font-medium flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-blue-500/10 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                </svg>
                Reply
              </button>
              
              {comment.replies && comment.replies.length > 0 && (
                <button
                  onClick={() => setShowReplies(!showReplies)}
                  className="text-gray-400 hover:text-gray-300 text-sm font-medium flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-gray-700/50 transition-colors"
                >
                  {showReplies ? (
                    <>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
                      </svg>
                      Hide Replies
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                      {comment.replies.length} {comment.replies.length === 1 ? 'Reply' : 'Replies'}
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {/* Reply form */}
          {isReplying && (
            <form onSubmit={submitReply} className="mt-4">
              <textarea
                value={replyContent}
                onChange={(e) => setReplyContent(e.target.value)}
                placeholder={`Reply to ${userName}...`}
                className="w-full bg-gray-900/70 border border-green-500/50 rounded-lg p-4 text-white focus:outline-none focus:ring-2 focus:ring-green-500/30 focus:border-green-500 transition-all"
                rows="2"
                autoFocus
              />
              <div className="flex gap-3 mt-3">
                <Button
                  type="submit"
                  bgColor="bg-green-600 hover:bg-green-700"
                  className="px-5 py-2.5 rounded-lg"
                >
                  Post Reply
                </Button>
                <Button
                  type="button"
                  bgColor="bg-gray-700 hover:bg-gray-600"
                  className="px-5 py-2.5 rounded-lg"
                  onClick={() => {
                    setIsReplying(false);
                    setReplyContent('');
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}

          {/* Replies */}
          {showReplies && comment.replies && (
            <div className="mt-4 space-y-3">
              {comment.replies.map(reply => (
                <Comment key={reply.$id} comment={reply} level={level + 1} />
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  // Organize comments into tree structure
  const organizedComments = organizeComments(allComments);

  // Get current user's profile picture
  const currentUserProfilePicture = userData ? profilePictures[userData.$id] : null;
  const currentUserInitials = userData ? getUserInitials(userData.$id) : 'U';
  const currentUserAvatarColor = userData ? getAvatarColor(userData.$id) : '#6B7280';

  // Main render
  if (error) {
    return (
      <div className="mt-12">
        <h3 className="text-2xl font-bold text-blue-300 mb-6">
          Comments ({commentCount})
        </h3>
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6 text-center">
          <p className="text-red-300 mb-3">{error}</p>
          <p className="text-gray-400 text-sm mb-4">
            This might be due to Appwrite configuration. Please check:
            1. Comments collection exists
            2. Database ID is correct
          </p>
          <Button
            onClick={fetchAllComments}
            bgColor="bg-blue-600 hover:bg-blue-700"
            className="px-5 py-2.5"
          >
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mt-12">
        <h3 className="text-2xl font-bold text-blue-300 mb-6">
          Comments
        </h3>
        <div className="text-center py-10">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-gray-400">Loading comments...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-12">
      {/* Comments header */}
      <div className="mb-8">
        <h3 className="text-2xl md:text-3xl font-bold text-blue-300 mb-2">
          💬 Comments ({commentCount})
        </h3>
        <p className="text-gray-400">Join the conversation and share your thoughts</p>
      </div>

      {/* Comment input for logged-in users */}
      {userData ? (
        <form onSubmit={submitComment} className="mb-10">
          <div className="bg-gradient-to-br from-gray-800/50 to-gray-900/50 rounded-2xl p-6 border border-gray-700/50">
            <div className="flex items-center gap-3 mb-4">
              {/* Current user's profile picture/avatar */}
              <Link 
                to={`/profile/${userData.$id}`}
                className="relative group cursor-pointer"
              >
                {currentUserProfilePicture ? (
                  <div className="relative">
                    <img
                      src={currentUserProfilePicture}
                      alt="Your profile"
                      className="w-12 h-12 rounded-full object-cover border-2 border-gray-600 shadow-lg group-hover:border-blue-500 transition-all duration-300"
                      onError={(e) => {
                        console.error("❌ Profile image failed to load");
                        e.target.style.display = 'none';
                      }}
                      crossOrigin="anonymous"
                    />
                    {/* Fallback initials */}
                    <div 
                      className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg shadow-lg border-2 border-gray-600 absolute top-0 left-0 group-hover:border-blue-500 transition-all duration-300"
                      style={{ 
                        backgroundColor: currentUserAvatarColor,
                        display: 'none'
                      }}
                      ref={el => {
                        if (el && el.previousSibling && el.previousSibling.style.display === 'none') {
                          el.style.display = 'flex';
                        }
                      }}
                    >
                      {currentUserInitials}
                    </div>
                  </div>
                ) : (
                  <div 
                    className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg shadow-lg border-2 border-gray-600 group-hover:border-blue-500 transition-all duration-300"
                    style={{ backgroundColor: currentUserAvatarColor }}
                  >
                    {currentUserInitials}
                  </div>
                )}
                
                {/* Hover tooltip */}
                <div className="absolute left-1/2 transform -translate-x-1/2 bottom-full mb-2 hidden group-hover:block z-10">
                  <div className="bg-gray-900 text-white text-xs rounded py-1 px-2 whitespace-nowrap">
                    Your profile
                  </div>
                  <div className="absolute left-1/2 transform -translate-x-1/2 top-full w-0 h-0 border-l-4 border-r-4 border-t-4 border-l-transparent border-r-transparent border-t-gray-900"></div>
                </div>
              </Link>
              
              <div>
                <h4 className="font-bold text-blue-300">
                  {userData.name || userData.email?.split('@')[0] || 'Anonymous'}
                </h4>
                <p className="text-sm text-gray-400">Posting as yourself</p>
              </div>
            </div>
            <textarea
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Share your thoughts on this article..."
              className="w-full bg-gray-900/70 border border-gray-700 rounded-xl p-5 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-all min-h-[120px] text-[1.05rem]"
              rows="4"
            />
            <div className="flex justify-between items-center mt-4">
              <p className="text-sm text-gray-400">
                {newComment.length > 0 ? `${newComment.length} characters` : 'Write something...'}
              </p>
              <Button
                type="submit"
                bgColor="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
                className="px-8 py-3 rounded-xl font-bold shadow-lg hover:shadow-xl transition-all hover:scale-105"
                disabled={!newComment.trim()}
              >
                Post Comment
              </Button>
            </div>
          </div>
        </form>
      ) : (
        <div className="bg-gradient-to-br from-gray-800/50 to-gray-900/50 rounded-2xl p-8 border border-gray-700/50 mb-10 text-center">
          <div className="w-16 h-16 bg-gradient-to-br from-blue-500/20 to-purple-600/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
          <h4 className="text-xl font-bold text-blue-300 mb-2">Join the Discussion</h4>
          <p className="text-gray-300 mb-4">Please log in to leave a comment and share your thoughts</p>
          <div className="flex gap-4 justify-center">
            <Button
              onClick={() => window.location.href = '/login'}
              bgColor="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
              className="px-6 py-3 rounded-xl font-medium"
            >
              Log In
            </Button>
            <Button
              onClick={() => window.location.href = '/signup'}
              bgColor="bg-gradient-to-r from-gray-700 to-gray-800 hover:from-gray-800 hover:to-gray-900"
              className="px-6 py-3 rounded-xl font-medium"
            >
              Sign Up
            </Button>
          </div>
        </div>
      )}

      {/* Comments list */}
      <div className="space-y-6">
        {organizedComments.length === 0 ? (
          <div className="text-center py-12 bg-gradient-to-br from-gray-800/30 to-gray-900/30 rounded-2xl border border-gray-700/30">
            <div className="w-20 h-20 bg-gradient-to-br from-blue-500/10 to-purple-600/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-10 h-10 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
              </svg>
            </div>
            <h4 className="text-xl font-bold text-blue-300 mb-2">No Comments Yet</h4>
            <p className="text-gray-400 max-w-md mx-auto">
              Be the first to share your thoughts on this article. Your comment could start an amazing discussion!
            </p>
          </div>
        ) : (
          organizedComments.map(comment => (
            <Comment key={comment.$id} comment={comment} />
          ))
        )}
      </div>
    </div>
  );
}

export default Comments;