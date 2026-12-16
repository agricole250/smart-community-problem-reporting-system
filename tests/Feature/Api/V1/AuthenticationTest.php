<?php

namespace Tests\Feature\Api\V1;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_citizen_can_register_and_use_a_sanctum_bearer_token(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'full_name' => 'New Citizen',
            'email' => 'new.citizen@example.test',
            'phone' => '+250780000000',
            'password' => 'StrongPassword123',
            'password_confirmation' => 'StrongPassword123',
        ]);

        $response->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user.role.slug', 'citizen')
            ->assertJsonStructure(['data' => ['token', 'token_type', 'user']]);

        $this->assertTrue(Hash::check(
            'StrongPassword123',
            User::where('email', 'new.citizen@example.test')->value('password')
        ));

        $this->withToken($response->json('data.token'))
            ->getJson('/api/v1/auth/profile')
            ->assertOk()
            ->assertJsonPath('data.email', 'new.citizen@example.test');
    }

    public function test_login_rejects_bad_credentials_and_protected_routes_require_a_token(): void
    {
        $this->postJson('/api/v1/auth/login', [
            'email' => 'citizen@scrs.local',
            'password' => 'incorrect',
        ])->assertUnauthorized()
            ->assertJsonPath('success', false);

        $this->getJson('/api/v1/auth/profile')
            ->assertUnauthorized()
            ->assertJsonPath('success', false);
    }

    public function test_logout_revokes_only_the_current_access_token(): void
    {
        $this->postJson('/api/v1/auth/logout')->assertUnauthorized();

        $user = User::where('email', 'citizen@scrs.local')->firstOrFail();
        $currentToken = $user->createToken('current-session');
        $otherToken = $user->createToken('other-session');

        $this->withToken($currentToken->plainTextToken)
            ->postJson('/api/v1/auth/logout')
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('message', 'Current access token revoked.');

        $this->assertDatabaseMissing('personal_access_tokens', ['id' => $currentToken->accessToken->id]);
        Auth::forgetGuards();

        $this->withToken($currentToken->plainTextToken)
            ->getJson('/api/v1/auth/profile')
            ->assertUnauthorized();

        Auth::forgetGuards();
        $this->withToken($otherToken->plainTextToken)
            ->getJson('/api/v1/auth/profile')
            ->assertOk();

        $this->assertDatabaseHas('personal_access_tokens', ['id' => $otherToken->accessToken->id]);
    }

    public function test_api_returns_json_unauthorized_without_an_accept_header(): void
    {
        $this->get('/api/v1/auth/profile')
            ->assertUnauthorized()
            ->assertJsonPath('message', 'Unauthenticated.');
    }

    public function test_citizen_cannot_manage_departments(): void
    {
        $citizen = User::where('email', 'citizen@scrs.local')->firstOrFail();

        $this->actingAs($citizen, 'sanctum')
            ->postJson('/api/v1/departments', ['name' => 'Unauthorized Department'])
            ->assertForbidden();
    }
}
