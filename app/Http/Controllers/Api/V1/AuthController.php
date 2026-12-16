<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\ChangePasswordRequest;
use App\Http\Requests\Api\V1\LoginRequest;
use App\Http\Requests\Api\V1\RegisterRequest;
use App\Http\Requests\Api\V1\UpdateProfileRequest;
use App\Http\Resources\Api\V1\UserResource;
use App\Http\Responses\ApiResponse;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    use ApiResponse;

    public function register(RegisterRequest $request): JsonResponse
    {
        $role = Role::where('slug', 'citizen')->firstOrFail();
        $user = User::create([
            ...$request->validated(),
            'role_id' => $role->id,
            'is_active' => true,
        ])->load(['role', 'department']);

        $token = $user->createToken('scrs-client')->plainTextToken;

        return $this->successResponse([
            'user' => UserResource::make($user)->resolve(),
            'token' => $token,
            'token_type' => 'Bearer',
        ], 'Account registered successfully.', 201);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $credentials = $request->validated();
        $user = User::with(['role', 'department'])
            ->where('email', $credentials['email'])
            ->first();

        if ($user === null || ! $user->is_active || ! Hash::check($credentials['password'], $user->password)) {
            return response()->json([
                'success' => false,
                'message' => 'The supplied credentials are invalid.',
            ], 401);
        }

        $token = $user->createToken($credentials['device_name'] ?? 'scrs-client')->plainTextToken;

        return $this->successResponse([
            'user' => UserResource::make($user)->resolve(),
            'token' => $token,
            'token_type' => 'Bearer',
        ], 'Login successful.');
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()?->delete();

        return $this->successResponse(null, 'Current access token revoked.');
    }

    public function profile(Request $request): JsonResponse
    {
        $user = $request->user()->load(['role', 'department']);

        return $this->successResponse(UserResource::make($user)->resolve(), 'Profile retrieved successfully.');
    }

    public function updateProfile(UpdateProfileRequest $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();

        if (isset($data['email']) && $data['email'] !== $user->email) {
            $data['email_verified_at'] = null;
        }

        $user->update($data);

        return $this->successResponse(
            UserResource::make($user->fresh(['role', 'department']))->resolve(),
            'Profile updated successfully.'
        );
    }

    public function changePassword(ChangePasswordRequest $request): JsonResponse
    {
        $request->user()->update(['password' => $request->validated('password')]);
        $request->user()->tokens()->delete();

        return $this->successResponse(null, 'Password changed. Sign in again with your new password.');
    }
}
