<?php

namespace Tests\Feature;

// use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    /**
     * A basic test example.
     */
    public function test_the_application_returns_a_successful_response(): void
    {
        $response = $this->get('/');

        $response->assertStatus(200);
    }

    public function test_swagger_ui_is_available_and_loads_the_local_openapi_specification(): void
    {
        $this->get('/api/docs')
            ->assertOk()
            ->assertSee('swagger-ui')
            ->assertSee('/api/v1/openapi.yaml')
            ->assertSee('swagger-ui-bundle.js');
    }
}
